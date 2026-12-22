@echo off
chcp 65001 >nul
rem AI 중계 서버 켜기 (회사 PC, Windows). 창을 닫으면 서버가 꺼집니다.
rem API 키와 팀 코드는 이 파일에 적지 말고, 처음 한 번 "명령 프롬프트"에서 setx 로 넣어 두세요 (README 참고).
cd /d "%~dp0.."
if "%ANTHROPIC_API_KEY%"=="" (
  echo [오류] ANTHROPIC_API_KEY 가 없습니다. README의 "회사 PC에서 켜기" 2단계를 먼저 하세요.
  pause & exit /b 1
)
if "%TEAM_CODES%"=="" (
  echo [오류] TEAM_CODES 가 없습니다. README의 "회사 PC에서 켜기" 2단계를 먼저 하세요.
  pause & exit /b 1
)
set PYTHONIOENCODING=utf-8
py -3 -m pip install -q --disable-pip-version-check -r server\requirements.txt
if errorlevel 1 ( echo [오류] 파이썬 패키지 설치 실패. 파이썬이 설치돼 있는지 확인하세요. & pause & exit /b 1 )
py -3 server\ai_server.py
pause
