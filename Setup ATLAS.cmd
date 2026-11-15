@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if defined ATLAS_PYTHON goto custom_python
py -3.12 -c "import sys, struct; assert sys.platform == 'win32' and struct.calcsize('P') == 8" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: Install Windows CPython 3.12 with the Python launcher, then retry.
  pause
  exit /b 1
)
if not exist "backend\.venv\Scripts\python.exe" py -3.12 -m venv backend\.venv
if errorlevel 1 exit /b 1
goto install
:custom_python
"%ATLAS_PYTHON%" -c "import sys, struct; assert sys.platform == 'win32' and sys.version_info[:2] == (3, 12) and struct.calcsize('P') == 8" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: ATLAS_PYTHON must name Windows x64 CPython 3.12 python.exe.
  pause
  exit /b 1
)
if not exist "backend\.venv\Scripts\python.exe" "%ATLAS_PYTHON%" -m venv backend\.venv
if errorlevel 1 exit /b 1
:install
echo Installing pinned dependencies from the bundled wheelhouse. No network downloads.
"backend\.venv\Scripts\python.exe" -m pip install --no-index --find-links wheelhouse -r backend\requirements-preview.txt
if errorlevel 1 (
  echo ATLAS: Setup failed. See the error above. Windows x64 CPython 3.12 is required.
  pause
  exit /b 1
)
echo Ready. Open Start ATLAS.cmd. Stop with Ctrl+C in its window.
pause
