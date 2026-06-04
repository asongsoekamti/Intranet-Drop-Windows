@echo off
:: Idea and script by Andreas Hagi (instagram.com/hagiandreas)
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if %errorlevel% neq 0 (
  set "NODE=c:\Users\user\AppData\Local\Programs\cursor\resources\app\resources\helpers\node.exe"
) else (
  set "NODE=node"
)

set PORT=8080
for /f "delims=" %%p in ('"%NODE%" read-port.js') do set PORT=%%p

echo.
echo  Cek Intranet Drop - port %PORT%
echo  ----------------------------------------

netstat -ano | findstr ":%PORT%" | findstr "LISTENING" >nul
if %errorlevel% neq 0 (
  echo  [X] Server TIDAK jalan di port %PORT%
  echo.
  echo  Solusi: double-click start.bat dan biarkan jendela terbuka.
  echo  URL: http://127.0.0.1:%PORT%
) else (
  echo  [OK] Server berjalan di port %PORT%
  echo  Buka: http://127.0.0.1:%PORT%
)

echo.
pause
