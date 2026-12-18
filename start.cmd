@echo off
setlocal
cd /d "%~dp0"
echo Starting BANYA...
where node >nul 2>nul
if errorlevel 1 (
  echo A futtatashoz Node.js szukseges.
  pause
  exit /b 1
)
node server.js --open
echo.
echo BANYA has stopped.
pause
