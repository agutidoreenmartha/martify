@echo off
cd /d "%~dp0"
title Martify

where java >nul 2>nul
if errorlevel 1 (
  echo Java is not installed on this computer.
  echo Install Java 17 or newer from https://adoptium.net and try again.
  pause
  exit /b 1
)

echo Starting Martify...
echo Keep this window open while you listen. Close it to stop Martify.
echo.

:: open the browser after a few seconds, once Martify is ready
start "" cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:8080"

java -jar martify.jar
pause
