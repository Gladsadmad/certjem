# CertJem Setup Guide

## Quick Start (Development)

```bash
# 1. Install dependencies
cd api && npm install && cd ../ui && npm install && cd ..

# 2. Copy and configure environment
cp .env.example api/.env

# 3. Start API (port 3001)
cd api && npm run dev

# 4. Start UI (port 5173) in another terminal
cd ui && npm run dev
```

Open http://localhost:5173 — login with `admin@certjem.local` / `admin`.

## Production (Docker)

```bash
cp .env.example .env
# Edit .env and set JWT_SECRET to a secure random value

docker-compose up -d
```

- UI: http://your-server:5173
- API: http://your-server:3001

## First-time Setup

1. **Settings** → Set your ACME email (required for Let's Encrypt)
2. Use **Staging** directory for testing; switch to **Production** when ready
3. **Certificates** → New Certificate → add domains → click Provision
4. Your server must be reachable on port 80 for HTTP-01 challenges

## Registering Machines

1. **Machines** → Register Machine → enter a name → copy the API key
2. On each target machine:

```bash
# Linux/macOS (run as root)
curl -fsSL http://YOUR_CERTJEM_SERVER/agent/install.sh | bash -s -- \
  --key cjm_yourkey \
  --server http://YOUR_CERTJEM_SERVER

# Windows (run as Administrator)
$env:CERTJEM_SERVER="http://YOUR_CERTJEM_SERVER"
$env:CERTJEM_API_KEY="cjm_yourkey"
certjem-agent.ps1
```

The agent polls every 5 minutes, installs certificates to `/etc/certjem/certs/`, and updates the system CA trust store automatically.

## AI Assistant

1. Get a free API key at https://console.anthropic.com
2. **Settings → AI Assistant** → paste your key → click **Test**
3. Use the **AI Assistant** page to ask security questions in plain English
4. Use **Security Scanner → Explain with AI** to get an AI-generated action plan for any domain scan

Alternatively, set `ANTHROPIC_API_KEY` in `api/.env` before starting the server.

## Security Scanner

- **Security Scanner** → enter any domain → click **Scan**
- Checks: SSL certificate validity, TLS version, cipher suite, expiry
- Checks: 8 security headers (HSTS, CSP, X-Frame-Options, etc.)
- Checks: HTTP→HTTPS redirect
- Gives an overall grade (A+ to F) and per-category scores
- Click **Explain with AI** for a beginner-friendly breakdown

## Architecture

```
certjem/
├── api/          Express + TypeScript backend
│   └── src/
│       ├── routes/       REST endpoints (auth, certs, machines, bundles, logs, settings, ai, scanner)
│       ├── services/     ACME client, renewal scheduler
│       └── database.ts   SQLite (WAL mode)
├── ui/           Vite + React + Tailwind frontend
│   └── src/
│       ├── pages/        Dashboard, Certs, Machines, Bundles, Scanner, AI Assistant, Logs, Settings
│       └── components/   Layout, StatusBadge
└── agent/
    ├── certjem-agent.sh   Linux/macOS agent (bash)
    └── certjem-agent.ps1  Windows agent (PowerShell)
```

## CA Bundle Distribution

1. **CA Bundles** → Add CA Bundle → paste your PEM-encoded root/intermediate CA
2. Assign the bundle to machines
3. The agent will install to `/usr/local/share/ca-certificates/certjem/` and run `update-ca-certificates` / `update-ca-trust`
