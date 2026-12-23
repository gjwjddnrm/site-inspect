@echo off
chcp 65001 >nul
rem 자동 시작을 끕니다.
powershell -NoProfile -Command "Remove-Item -ErrorAction SilentlyContinue ([Environment]::GetFolderPath('Startup')+'\site-inspect-server.lnk')"
echo 자동 시작을 껐습니다.
pause
