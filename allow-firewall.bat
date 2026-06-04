@echo off
:: Idea and script by Andreas Hagi (instagram.com/hagiandreas)
:: Jalankan file ini: klik kanan -> Run as administrator
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if %errorlevel% neq 0 (
  set NODE=c:\Users\user\AppData\Local\Programs\cursor\resources\app\resources\helpers\node.exe
) else (
  set NODE=node
)

set PORT=8080
for /f "delims=" %%p in ('"%NODE%" read-port.js') do set PORT=%%p

echo Menambahkan aturan firewall untuk port %PORT% (Intranet Drop)...
echo.

netsh advfirewall firewall delete rule name="Intranet Drop" >nul 2>&1
netsh advfirewall firewall add rule name="Intranet Drop" dir=in action=allow protocol=TCP localport=%PORT% profile=private,public

if %errorlevel% neq 0 (
  echo GAGAL. Pastikan Anda menjalankan sebagai Administrator.
  pause
  exit /b 1
)

echo OK — port %PORT% diizinkan masuk dari jaringan LAN.
echo.
echo Dari laptop lain: http://^<IP-PC-server^>:%PORT%
echo (cek IP dengan ipconfig — IPv4 Address)
echo.
pause
