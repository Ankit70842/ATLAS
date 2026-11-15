@echo off
setlocal
set "ATLAS_BACKEND=%~dp0backend"
set "ATLAS_RUNTIME=%ATLAS_BACKEND%\.venv\Scripts\python.exe"
cd /d "%ATLAS_BACKEND%" || exit /b 1
if not exist "%ATLAS_RUNTIME%" (
  echo ATLAS: Windows CPython 3.12 and a local environment are required.
  echo Run Setup ATLAS.cmd once. It installs dependencies only when you request it.
  pause
  exit /b 1
)
"%ATLAS_RUNTIME%" -c "import sys, fastapi, uvicorn, httpx, sgp4, websockets; assert sys.version_info[:2] == (3, 12)" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: Missing dependencies or incompatible Python. Run Setup ATLAS.cmd.
  pause
  exit /b 1
)
"%ATLAS_RUNTIME%" -m app.launch %*
set "ATLAS_EXIT=%errorlevel%"
if not "%ATLAS_EXIT%"=="0" pause
exit /b %ATLAS_EXIT%
