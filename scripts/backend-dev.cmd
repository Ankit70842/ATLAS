@echo off
setlocal
cd /d "%~dp0..\backend" || exit /b 1
if not exist ".venv\Scripts\python.exe" (
  echo ATLAS: Missing Windows Python environment. From the project root run:
  echo   py -3.12 -m venv backend\.venv
  echo   backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-lock.txt
  exit /b 1
)
".venv\Scripts\python.exe" -c "import fastapi, uvicorn" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: Backend dependencies are missing or incompatible. From the project root run:
  echo   backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-lock.txt
  exit /b 1
)
".venv\Scripts\python.exe" -m app.dev %*
exit /b %errorlevel%
