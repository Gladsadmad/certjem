# CertJem Agent v1.0.0 - Windows PowerShell Agent
# Keeps certificates and CA bundles up to date on Windows machines.
# Run as Administrator. Configure $env:CERTJEM_SERVER and $env:CERTJEM_API_KEY.

param(
  [string]$Server   = $env:CERTJEM_SERVER,
  [string]$ApiKey   = $env:CERTJEM_API_KEY,
  [int]   $Interval = 300,
  [switch]$Once
)

$VERSION = "1.0.0"

if (-not $Server -or -not $ApiKey) {
  Write-Error "CERTJEM_SERVER and CERTJEM_API_KEY environment variables (or -Server/-ApiKey params) required."
  exit 1
}

$LogFile = "$env:ProgramData\CertJem\agent.log"
$CertDir = "$env:ProgramData\CertJem\certs"
New-Item -ItemType Directory -Force -Path (Split-Path $LogFile) | Out-Null
New-Item -ItemType Directory -Force -Path $CertDir | Out-Null

function Write-Log([string]$Level, [string]$Msg) {
  $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  $line = "[$ts] [$Level] $Msg"
  Add-Content -Path $LogFile -Value $line
  Write-Host $line
}

function Invoke-Api([string]$Path, [string]$Method = "GET", [string]$Body = $null) {
  $headers = @{ "X-Api-Key" = $ApiKey; "Content-Type" = "application/json" }
  $uri = "$Server/api/$Path"
  if ($Body) {
    return Invoke-RestMethod -Uri $uri -Method $Method -Headers $headers -Body $Body -ErrorAction Stop
  }
  return Invoke-RestMethod -Uri $uri -Method $Method -Headers $headers -ErrorAction Stop
}

function Register-Machine {
  $hostname = $env:COMPUTERNAME
  $os = (Get-CimInstance Win32_OperatingSystem).Caption
  $payload = @{ hostname = $hostname; os = $os; agent_version = $VERSION } | ConvertTo-Json
  try {
    Invoke-Api "machines/register" "POST" $payload | Out-Null
    Write-Log "INFO" "Heartbeat OK ($hostname)"
  } catch {
    Write-Log "WARN" "Heartbeat failed: $_"
  }
}

function Install-Cert([int]$CertId, [string]$Name, [string]$CertPem, [string]$ChainPem, [string]$InstallPath) {
  $safeName = $Name -replace '[/\\: ]', '_'
  $dir = if ($InstallPath) { $InstallPath } else { "$CertDir\$safeName" }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  Set-Content -Path "$dir\cert.pem"      -Value $CertPem  -Encoding UTF8
  Set-Content -Path "$dir\chain.pem"     -Value $ChainPem -Encoding UTF8
  Set-Content -Path "$dir\fullchain.pem" -Value "$CertPem`n$ChainPem" -Encoding UTF8

  # Import to Windows cert store
  try {
    $certBytes = [System.Convert]::FromBase64String(
      ($CertPem -replace '-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s', '')
    )
    $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList @($certBytes)
    $store = New-Object System.Security.Cryptography.X509Certificates.X509Store("My", "LocalMachine")
    $store.Open("ReadWrite")
    $store.Add($cert)
    $store.Close()
    Write-Log "INFO" "Installed cert '$Name' to Windows cert store and $dir"
  } catch {
    Write-Log "WARN" "Could not import to Windows cert store: $_"
  }

  # Report back
  $payload = @{ certificate_id = $CertId; status = "installed"; install_path = $dir } | ConvertTo-Json
  try { Invoke-Api "certificates/machine/status" "POST" $payload | Out-Null } catch {}
}

function Sync-Certs {
  try {
    $certs = Invoke-Api "certificates/machine/assigned"
    Write-Log "INFO" "Syncing $($certs.Count) certificate(s)"
    foreach ($c in $certs) {
      if (-not $c.cert_pem) { continue }
      Install-Cert $c.id $c.name $c.cert_pem ($c.chain_pem ?? '') ($c.install_path ?? '')
    }
  } catch {
    Write-Log "WARN" "Failed to sync certs: $_"
  }
}

function Install-CaBundle([int]$BundleId, [string]$Name, [string]$Pem) {
  try {
    $pemLines = $Pem -split '-----END CERTIFICATE-----'
    foreach ($block in $pemLines) {
      $block = $block.Trim()
      if (-not $block) { continue }
      $full = "$block`n-----END CERTIFICATE-----"
      $b64 = $full -replace '-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s', ''
      if (-not $b64) { continue }
      $bytes = [System.Convert]::FromBase64String($b64)
      $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList @($bytes)
      $store = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "LocalMachine")
      $store.Open("ReadWrite")
      $store.Add($cert)
      $store.Close()
    }
    Write-Log "INFO" "Installed CA bundle '$Name' to Windows Trusted Root store"
    $payload = @{ ca_bundle_id = $BundleId; status = "installed" } | ConvertTo-Json
    Invoke-Api "machines/machine/bundle-status" "POST" $payload | Out-Null
  } catch {
    Write-Log "WARN" "Failed to install CA bundle '$Name': $_"
  }
}

function Sync-Bundles {
  try {
    $bundles = Invoke-Api "machines/machine/bundles"
    if (-not $bundles -or $bundles.Count -eq 0) { return }
    Write-Log "INFO" "Syncing $($bundles.Count) CA bundle(s)"
    foreach ($b in $bundles) {
      if (-not $b.bundle_pem) { continue }
      Install-CaBundle $b.id $b.name $b.bundle_pem
    }
  } catch {
    Write-Log "WARN" "Failed to sync CA bundles: $_"
  }
}

Write-Log "INFO" "CertJem Agent v$VERSION starting (Server: $Server)"

while ($true) {
  Register-Machine
  Sync-Certs
  Sync-Bundles

  if ($Once) { Write-Log "INFO" "Done (--once)"; exit 0 }

  Write-Log "INFO" "Sleeping ${Interval}s"
  Start-Sleep -Seconds $Interval
}
