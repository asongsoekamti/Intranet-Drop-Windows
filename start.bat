@echo off
:: Idea and script by Andreas Hagi (instagram.com/hagiandreas)
setlocal enabledelayedexpansion
cd /d "%~dp0"

title Intranet Drop Server

if not exist "storage" mkdir storage

where node >nul 2>&1
if %errorlevel% neq 0 (
  set "NODE=c:\Users\user\AppData\Local\Programs\cursor\resources\app\resources\helpers\node.exe"
  if not exist "!NODE!" (
    echo.
    echo  ERROR: Node.js tidak ditemukan.
    echo  Install dari https://nodejs.org lalu jalankan lagi start.bat
    echo.
    pause
    exit /b 1
  )
) else (
  set "NODE=node"
)

set PORT=8080
for /f "delims=" %%p in ('"%NODE%" read-port.js') do set PORT=%%p

:: --- Matikan server LAMA yang masih memakai port ini (cegah kode usang) ---
echo  Membersihkan server lama di port %PORT% (jika ada)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  echo   Menutup proses lama PID %%a
  taskkill /F /PID %%a >nul 2>&1
)

echo.
echo  ============================================
echo   INTRANET DROP - Server
echo   Port aktif: %PORT%  (dari config.json)
echo  ============================================
echo.
echo  PC ini:        http://127.0.0.1:%PORT%
echo  Control panel: http://127.0.0.1:%PORT%/admin
echo  Index of:      http://127.0.0.1:%PORT%/index-of
echo.
echo  PENTING: Jangan tutup jendela ini saat dipakai!
echo.

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do echo  Laptop lain:   http://%%b:%PORT%
  goto :ipdone
)
:ipdone
echo.
echo  Membuka browser...
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:%PORT%"

echo  Menjalankan server...
echo.
"%NODE%" server.js
echo.
echo  Server berhenti. Tekan tombol apa saja untuk menutup.
pause >nul
