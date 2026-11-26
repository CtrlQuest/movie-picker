@echo off
rem Movie Picker - start on Windows. Double-click this file, or run it from a terminal.
rem Add "tunnel" to also open a free Cloudflare quick tunnel:  start.bat tunnel
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies...
  call npm install --omit=dev --no-fund --no-audit || (pause & exit /b 1)
)

if not exist .env if exist .env.example copy .env.example .env >nul && echo Created .env from .env.example - edit it to set your Jellyfin server.

if /i "%~1"=="tunnel" (
  where cloudflared >nul 2>nul
  if errorlevel 1 (
    echo cloudflared is not installed. Install it with:  winget install --id Cloudflare.cloudflared
    pause
    exit /b 1
  )
  start "Movie Picker" cmd /k node server.js
  echo Starting a Cloudflare quick tunnel. Share the https://....trycloudflare.com address it prints.
  cloudflared tunnel --url http://localhost:3000
) else (
  node server.js
)
