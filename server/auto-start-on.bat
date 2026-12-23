@echo off
chcp 65001 >nul
rem PC에 로그인하면 점검 서버가 자동으로 (작업 표시줄에 최소화된 채) 켜지게 합니다.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\site-inspect-server.lnk');$s.TargetPath='%~dp0start-windows.bat';$s.WorkingDirectory='%~dp0..';$s.WindowStyle=7;$s.Save()"
if errorlevel 1 ( echo [오류] 자동 시작 등록에 실패했습니다. & pause & exit /b 1 )
echo.
echo 완료: 이제 PC에 로그인하면 점검 서버가 자동으로 켜집니다 (작업 표시줄에 최소화).
echo 끄려면 auto-start-off.bat 을 실행하세요.
pause
