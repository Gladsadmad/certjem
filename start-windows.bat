@echo off
title CertJem
echo.
echo  ╔══════════════════════════════════════╗
echo  ║         CertJem v1.0.0               ║
echo  ║  Certificate Management + Security   ║
echo  ╚══════════════════════════════════════╝
echo.

:: Check Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
  echo ERROR: Node.js is not installed.
  echo Download it from https://nodejs.org
  pause
  exit /b 1
)

:: Copy env if not present
if not exist api\.env (
  copy api\.env.example api\.env
  echo Created api\.env from template - edit it to configure your settings.
  echo.
)

:: Install API deps if needed
if not exist api\node_modules (
  echo Installing API dependencies...
  cd api && npm install --production && cd ..
)

echo Starting CertJem API on http://localhost:3001
echo Starting CertJem UI  on http://localhost:5173
echo.
echo Default login: admin@certjem.local / admin
echo.
echo Press Ctrl+C to stop.
echo.

start "CertJem API" cmd /k "cd api && node dist/index.js"
timeout /t 2 /nobreak >nul
start "CertJem UI"  cmd /k "cd ui  && npx serve dist -l 5173"
timeout /t 2 /nobreak >nul

start http://localhost:5173
