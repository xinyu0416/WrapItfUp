@echo off
setlocal
cd /d "%~dp0"
node mcp\http.js
if errorlevel 1 pause
