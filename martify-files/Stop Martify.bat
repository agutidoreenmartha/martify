@echo off
:: Stops Martify, whether it runs in a window or in the background.
:: It closes whatever program is listening on port 8080.
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"
echo Martify has been stopped.
timeout /t 3 >nul
