@echo off
:: Idea and script by Andreas Hagi (instagram.com/hagiandreas)
:: Mematikan SEMUA server Intranet Drop yang tersisa lalu start ulang bersih.
setlocal enabledelayedexpansion
cd /d "%~dp0"

where node >nul 2>&1
if %errorlevel% neq 0 (
  set "NODE=c:\Users\user\AppData\Local\Programs\cursor\resources\app\resources\helpers\node.exe"
) else (
  set "NODE=node"
)

set PORT=8080
for /f "delims=" %%p in ('"%NODE%" read-port.js') do set PORT=%%p

echo  Menutup server lama di port %PORT%...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)
echo  Selesai. Memulai ulang...
echo.

call start.bat
