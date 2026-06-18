#!/usr/bin/env bash
# CertJem Agent v1.0.0
# Runs on managed machines to install/update certificates and CA bundles.
# Usage: certjem-agent.sh [--once]
set -euo pipefail

CERTJEM_VERSION="1.0.0"
CONFIG_FILE="${CERTJEM_CONFIG:-/etc/certjem/agent.conf}"
LOG_FILE="${CERTJEM_LOG:-/var/log/certjem-agent.log}"
CERT_DIR="${CERTJEM_CERT_DIR:-/etc/certjem/certs}"
CA_DIR="${CERTJEM_CA_DIR:-/usr/local/share/ca-certificates/certjem}"
POLL_INTERVAL="${CERTJEM_INTERVAL:-300}"   # seconds between polls
RUN_ONCE="${1:-}"

# ── Logging ─────────────────────────────────────────────────────────────────

log() {
  local level="$1"; shift
  local msg="$*"
  local ts; ts="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  echo "[$ts] [$level] $msg" | tee -a "$LOG_FILE"
}

info()  { log INFO  "$@"; }
warn()  { log WARN  "$@"; }
error() { log ERROR "$@"; }

# ── Config ───────────────────────────────────────────────────────────────────

load_config() {
  if [[ ! -f "$CONFIG_FILE" ]]; then
    error "Config not found at $CONFIG_FILE"
    error "Run the installer: curl -fsSL https://YOUR_HOST/agent/install.sh | bash -s -- --key YOUR_KEY"
    exit 1
  fi
  # shellcheck disable=SC1090
  source "$CONFIG_FILE"
  : "${CERTJEM_SERVER:?CERTJEM_SERVER not set in $CONFIG_FILE}"
  : "${CERTJEM_API_KEY:?CERTJEM_API_KEY not set in $CONFIG_FILE}"
}

# ── API helpers ──────────────────────────────────────────────────────────────

api_get() {
  curl -sf \
    -H "X-Api-Key: $CERTJEM_API_KEY" \
    -H "Content-Type: application/json" \
    --retry 3 --retry-delay 5 \
    "$CERTJEM_SERVER/api/$1"
}

api_post() {
  local path="$1"; shift
  curl -sf \
    -H "X-Api-Key: $CERTJEM_API_KEY" \
    -H "Content-Type: application/json" \
    -d "$1" \
    --retry 3 --retry-delay 5 \
    "$CERTJEM_SERVER/api/$path"
}

# ── Registration heartbeat ───────────────────────────────────────────────────

register() {
  local hostname; hostname="$(hostname -f 2>/dev/null || hostname)"
  local os; os="$(uname -s -r 2>/dev/null || echo unknown)"
  local payload
  payload="$(cat <<EOF
{
  "hostname": "$hostname",
  "os": "$os",
  "agent_version": "$CERTJEM_VERSION"
}
EOF
)"
  api_post "machines/register" "$payload" > /dev/null && info "Heartbeat OK ($hostname)"
}

# ── Certificate installation ─────────────────────────────────────────────────

install_cert() {
  local cert_id="$1"
  local name="$2"
  local cert_pem="$3"
  local chain_pem="$4"
  local install_path="$5"

  local target_dir
  if [[ -n "$install_path" ]]; then
    target_dir="$install_path"
  else
    target_dir="$CERT_DIR/$name"
  fi

  mkdir -p "$target_dir"
  chmod 750 "$target_dir"

  echo "$cert_pem"   > "$target_dir/cert.pem"
  echo "$chain_pem"  > "$target_dir/chain.pem"
  cat "$target_dir/cert.pem" "$target_dir/chain.pem" > "$target_dir/fullchain.pem"
  chmod 644 "$target_dir"/*.pem

  info "Installed cert '$name' to $target_dir"

  # Report back
  local payload
  payload="$(cat <<EOF
{"certificate_id": $cert_id, "status": "installed", "install_path": "$target_dir"}
EOF
)"
  api_post "certificates/machine/status" "$payload" > /dev/null
}

sync_certs() {
  local certs_json
  if ! certs_json="$(api_get "certificates/machine/assigned" 2>&1)"; then
    warn "Failed to fetch assigned certs: $certs_json"
    return 1
  fi

  local count; count="$(echo "$certs_json" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' 2>/dev/null || echo 0)"
  info "Syncing $count certificate(s)"

  echo "$certs_json" | python3 - <<'PYEOF'
import json, sys, subprocess, os

data = json.load(sys.stdin)
for cert in data:
    cid   = cert['id']
    name  = cert['name'].replace('/', '_').replace(' ', '-')
    cpem  = cert.get('cert_pem') or ''
    chain = cert.get('chain_pem') or ''
    path  = cert.get('install_path') or ''
    if not cpem:
        continue
    os.environ['_CJ_ID']    = str(cid)
    os.environ['_CJ_NAME']  = name
    os.environ['_CJ_CERT']  = cpem
    os.environ['_CJ_CHAIN'] = chain
    os.environ['_CJ_PATH']  = path
    subprocess.run(['bash', '-c', '''
        install_cert "$_CJ_ID" "$_CJ_NAME" "$_CJ_CERT" "$_CJ_CHAIN" "$_CJ_PATH"
    '''])
PYEOF
}

# ── CA bundle installation ───────────────────────────────────────────────────

install_ca_bundle() {
  local bundle_id="$1"
  local name="$2"
  local pem="$3"

  mkdir -p "$CA_DIR"

  local safe_name; safe_name="$(echo "$name" | tr ' /' '_-')"
  local target="$CA_DIR/${safe_name}.crt"

  echo "$pem" > "$target"
  chmod 644 "$target"

  info "Installed CA bundle '$name' to $target"

  # Update system trust store
  if command -v update-ca-certificates &>/dev/null; then
    update-ca-certificates --fresh 2>&1 | tail -2 | while read -r line; do info "CA trust: $line"; done
  elif command -v update-ca-trust &>/dev/null; then
    update-ca-trust extract && info "CA trust updated (RHEL/CentOS)"
  else
    warn "No system CA update command found (install ca-certificates package)"
  fi

  # Report back
  local payload
  payload="$(cat <<EOF
{"ca_bundle_id": $bundle_id, "status": "installed"}
EOF
)"
  api_post "machines/machine/bundle-status" "$payload" > /dev/null
}

sync_bundles() {
  local bundles_json
  if ! bundles_json="$(api_get "machines/machine/bundles" 2>&1)"; then
    warn "Failed to fetch CA bundles: $bundles_json"
    return 1
  fi

  local count; count="$(echo "$bundles_json" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' 2>/dev/null || echo 0)"
  [[ "$count" -eq 0 ]] && return 0
  info "Syncing $count CA bundle(s)"

  echo "$bundles_json" | python3 - <<'PYEOF'
import json, sys, subprocess, os

data = json.load(sys.stdin)
for b in data:
    bid  = b['id']
    name = b['name']
    pem  = b.get('bundle_pem') or ''
    if not pem:
        continue
    os.environ['_CJ_BID']  = str(bid)
    os.environ['_CJ_BNAME']= name
    os.environ['_CJ_BPEM'] = pem
    subprocess.run(['bash', '-c', '''
        install_ca_bundle "$_CJ_BID" "$_CJ_BNAME" "$_CJ_BPEM"
    '''])
PYEOF
}

# ── Main loop ────────────────────────────────────────────────────────────────

main() {
  load_config
  mkdir -p "$CERT_DIR" "$(dirname "$LOG_FILE")"

  info "CertJem Agent v$CERTJEM_VERSION starting"
  info "Server: $CERTJEM_SERVER"

  while true; do
    register  || true
    sync_certs   || true
    sync_bundles || true

    [[ "$RUN_ONCE" == "--once" ]] && { info "Done (--once)"; exit 0; }

    info "Sleeping ${POLL_INTERVAL}s before next sync"
    sleep "$POLL_INTERVAL"
  done
}

# Export functions so python3 subshells can use them via bash -c
export -f log info warn error install_cert install_ca_bundle
export CERTJEM_VERSION

main
