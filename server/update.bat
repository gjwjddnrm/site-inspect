@echo off
chcp 65001 >nul
rem 지금 바로 새 버전 받기. (서버가 켜져 있으면 30분마다 알아서 받으니 급할 때만)
cd /d "%~dp0.."
where git >nul 2>nul || ( echo [오류] Git이 설치되어 있지 않습니다. & pause & exit /b 1 )
if not exist ".git" ( echo [오류] 이 폴더는 GitHub에서 받은 폴더가 아닙니다. install-windows.bat 으로 설치하세요. & pause & exit /b 1 )
git pull --ff-only
if errorlevel 1 ( echo. & echo [오류] 새 버전을 받지 못했습니다. 인터넷·GitHub 로그인을 확인하세요. & pause & exit /b 1 )
echo.
echo 완료. 휴대폰·PC 화면은 새로고침하면 바로 적용됩니다.
echo (서버 창에 '서버 파일도 바뀌었습니다'가 뜨면 그 창만 닫고 start-windows.bat 을 다시 켜세요.)
pause
