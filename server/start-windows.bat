@echo off
chcp 65001 >nul
rem 점검 플랫폼 켜기 (회사 PC, Windows). 창을 닫으면 꺼집니다.
rem API 키가 없으면 '화면만' 켜집니다 (AI는 각자 쓰는 AI 앱에 직접 보내는 방식).
rem API 키·팀 코드는 이 파일에 적지 말고 setx 로 넣으세요 (README 참고).
cd /d "%~dp0.."
set PYTHONIOENCODING=utf-8
rem GitHub에서 받은 폴더면 켤 때마다 새 버전 받기 (실패해도 그냥 켬)
if exist ".git" (
  where git >nul 2>nul && (
    echo 새 버전 확인 중...
    git pull --ff-only -q || echo [알림] 새 버전을 받지 못했습니다. 지금 버전으로 켭니다.
  )
)
if not "%ANTHROPIC_API_KEY%"=="" (
  py -3 -m pip install -q --disable-pip-version-check -r server\requirements.txt
  if errorlevel 1 ( echo [오류] 파이썬 패키지 설치 실패. & pause & exit /b 1 )
)
py -3 server\ai_server.py
pause
