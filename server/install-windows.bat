@echo off
chcp 65001 >nul
rem 처음 한 번만: GitHub에서 점검 플랫폼을 받아 설치하고, 자동 시작·자동 업데이트를 켭니다.
rem 이 파일은 아무 곳(바탕화면 등)에서 실행해도 됩니다.
set REPO=https://github.com/gjwjddnrm/site-inspect.git
set DEST=%USERPROFILE%\site-inspect-app
where git >nul 2>nul || (
  echo [안내] Git이 없습니다. 열리는 페이지에서 Git을 받아 설치한 뒤 이 파일을 다시 실행하세요.
  start "" https://git-scm.com/download/win
  pause & exit /b 1
)
where py >nul 2>nul || ( echo [오류] 파이썬이 없습니다. python.org 에서 설치한 뒤 다시 실행하세요. & pause & exit /b 1 )
if exist "%DEST%\.git" (
  echo 이미 설치되어 있습니다. 새 버전만 받습니다.
  git -C "%DEST%" pull --ff-only
) else (
  echo GitHub에서 받는 중... 처음 한 번은 GitHub 로그인 창이 뜹니다.
  git clone %REPO% "%DEST%"
)
if errorlevel 1 ( echo. & echo [오류] 받지 못했습니다. 인터넷·GitHub 로그인을 확인하세요. & pause & exit /b 1 )
echo.
echo 설치 위치: %DEST%
echo.
echo ※ 예전 점검 서버 창(검은 창)이 켜져 있으면 지금 닫아 주세요. 닫았으면 아무 키나 누르세요.
pause >nul
call "%DEST%\server\auto-start-on.bat"
start "점검 서버" "%DEST%\server\start-windows.bat"
echo.
echo 끝. 앞으로는 PC를 켜면 서버가 자동으로 켜지고, 새 버전도 알아서 받습니다.
echo 예전에 압축 풀어 쓰던 site-inspect 폴더는 지워도 됩니다.
pause
