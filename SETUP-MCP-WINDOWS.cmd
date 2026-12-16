@echo off
setlocal
cd /d "%~dp0"
node tools\mcp-config.js
if errorlevel 1 (
  echo Please install Node.js 24 LTS and try again.
  pause
  exit /b 1
)
echo Add one matching configuration under .local-config to your MCP client.
pause
