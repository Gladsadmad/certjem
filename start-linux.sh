#!/usr/bin/env bash
set -e

echo ""
echo " ╔══════════════════════════════════════╗"
echo " ║         CertJem v1.0.0               ║"
echo " ║  Certificate Management + Security   ║"
echo " ╚══════════════════════════════════════╝"
echo ""

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "ERROR: Node.js is not installed. Install from https://nodejs.org"
  exit 1
fi

# Create .env if missing
if [ ! -f api/.env ]; then
  cp api/.env.example api/.env
  echo "Created api/.env from template — edit it to configure your settings."
  echo ""
fi

# Install API deps if needed
if [ ! -d api/node_modules ]; then
  echo "Installing API dependencies..."
  (cd api && npm install --production)
fi

echo "Starting CertJem API on http://localhost:3001"
echo "Starting CertJem UI  on http://localhost:5173"
echo ""
echo "Default login: admin@certjem.local / admin"
echo ""
echo "Press Ctrl+C to stop."
echo ""

# Start API in background
(cd api && node dist/index.js) &
API_PID=$!

# Start UI static server
(cd ui && npx serve dist -l 5173) &
UI_PID=$!

# Open browser
sleep 2
if command -v xdg-open &>/dev/null; then xdg-open http://localhost:5173; fi

trap "kill $API_PID $UI_PID 2>/dev/null; exit" INT TERM
wait
