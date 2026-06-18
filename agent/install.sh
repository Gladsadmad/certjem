#!/usr/bin/env bash
# CertJem Agent Installer
# Usage: curl -fsSL https://YOUR_HOST/agent/install.sh | bash -s -- --key cjm_xxxx [--server https://your-certjem.com]
set -euo pipefail

CERTJEM_VERSION="1.0.0"
INSTALL_DIR="/usr/local/bin"
CONFIG_DIR="/etc/certjem"
SERVICE_DIR="/etc/systemd/system"

API_KEY=""
SERVER=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --key)    API_KEY="$2";  shift 2 ;;
    --server) SERVER="$2";  shift 2 ;;
    *) echo "Unknown argument: $1"; exit 1 ;;
  esac
done

if [[ -z "$API_KEY" ]]; then
  echo "Error: --key required"
  echo "Usage: $0 --key cjm_xxxx [--server https://your-certjem.com]"
  exit 1
fi

# Auto-detect server from script URL if not provided
if [[ -z "$SERVER" ]]; then
  echo "Warning: --server not provided, using http://localhost:3001"
  SERVER="http://localhost:3001"
fi

echo "==> Installing CertJem Agent v$CERTJEM_VERSION"

# Ensure root
if [[ $EUID -ne 0 ]]; then
  echo "Error: installer must run as root (use sudo)" >&2
  exit 1
fi

# Install dependencies
echo "==> Checking dependencies..."
if command -v apt-get &>/dev/null; then
  apt-get install -y -q curl python3 ca-certificates
elif command -v yum &>/dev/null; then
  yum install -y -q curl python3 ca-certificates
elif command -v dnf &>/dev/null; then
  dnf install -y -q curl python3 ca-certificates
fi

# Download agent script
echo "==> Downloading agent..."
curl -fsSL "$SERVER/agent/certjem-agent.sh" -o "$INSTALL_DIR/certjem-agent"
chmod +x "$INSTALL_DIR/certjem-agent"

# Write config
echo "==> Writing config to $CONFIG_DIR/agent.conf"
mkdir -p "$CONFIG_DIR"
chmod 750 "$CONFIG_DIR"
cat > "$CONFIG_DIR/agent.conf" <<EOF
CERTJEM_SERVER="$SERVER"
CERTJEM_API_KEY="$API_KEY"
CERTJEM_INTERVAL="300"
EOF
chmod 600 "$CONFIG_DIR/agent.conf"

# Install systemd service
if command -v systemctl &>/dev/null; then
  echo "==> Installing systemd service..."
  cat > "$SERVICE_DIR/certjem-agent.service" <<EOF
[Unit]
Description=CertJem Certificate Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=$INSTALL_DIR/certjem-agent
Restart=always
RestartSec=30
EnvironmentFile=$CONFIG_DIR/agent.conf
StandardOutput=journal
StandardError=journal
SyslogIdentifier=certjem-agent

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable certjem-agent
  systemctl restart certjem-agent
  echo "==> Agent service started (systemctl status certjem-agent)"
else
  echo "==> No systemd detected. Run manually: certjem-agent"
fi

echo ""
echo "  CertJem Agent installed!"
echo "  Server:  $SERVER"
echo "  Config:  $CONFIG_DIR/agent.conf"
echo "  Logs:    journalctl -u certjem-agent -f"
echo ""
