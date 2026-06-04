@echo off
:: Idea and script by Andreas Hagi (instagram.com/hagiandreas)
:: Opsional: ubah Wi-Fi dari Public ke Private (firewall lebih longgar untuk LAN)
:: Klik kanan -> Run as administrator
powershell -NoProfile -Command "Get-NetConnectionProfile | Format-Table InterfaceAlias, NetworkCategory; $p = Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -eq 'Internet' -or $_.IPv4Connectivity -eq 'LocalNetwork' } | Select-Object -First 1; if ($p) { Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private; Write-Host 'Diubah ke Private:' $p.InterfaceAlias -ForegroundColor Green } else { Write-Host 'Tidak ada profil yang bisa diubah.' -ForegroundColor Yellow }"
echo.
pause
