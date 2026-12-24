@echo off
:: Starts Martify quietly in the background (no black window).
:: Put a shortcut to this file in the Startup folder (Win+R, type shell:startup)
:: and Martify will be ready every time you log in to Windows.
cd /d "%~dp0"
where javaw >nul 2>nul
if errorlevel 1 (
  echo Java is not installed. Install Java 17 or newer from https://adoptium.net
  pause
  exit /b 1
)
start "" javaw -jar martify.jar
