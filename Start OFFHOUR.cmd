@echo off
cd /d "%~dp0"
call npm run build || exit /b 1
set "PORT=5174"
start "" http://localhost:5174/
node server/server.cjs
pause
