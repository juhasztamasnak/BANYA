@echo off
setlocal
cd /d "%~dp0"
echo Starting BANYA...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0server-windows.ps1"
echo.
echo BANYA has stopped.
pause
