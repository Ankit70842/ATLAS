@echo off
setlocal
set "ATLAS_ROOT=%~dp0"
set "ATLAS_REQUIREMENTS=%ATLAS_ROOT%backend\requirements-preview.txt"
set "ATLAS_WHEELHOUSE=%ATLAS_ROOT%wheelhouse"
set "ATLAS_VENV=%ATLAS_ROOT%backend\.venv"
if not exist "%ATLAS_REQUIREMENTS%" (
  echo ATLAS: Missing bundled requirements file: "%ATLAS_REQUIREMENTS%"
  echo Extract the entire release ZIP and run this setup from the extracted folder.
  pause
  exit /b 1
)
if not exist "%ATLAS_WHEELHOUSE%\*.whl" (
  echo ATLAS: Missing bundled wheelhouse: "%ATLAS_WHEELHOUSE%"
  echo Extract the entire release ZIP before running setup.
  pause
  exit /b 1
)
if defined ATLAS_PYTHON goto custom_python
py -3.12 -c "import sys, struct; assert sys.platform == 'win32' and struct.calcsize('P') == 8" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: Install Windows CPython 3.12 with the Python launcher, then retry.
  pause
  exit /b 1
)
if not exist "%ATLAS_VENV%\Scripts\python.exe" py -3.12 -m venv "%ATLAS_VENV%"
if errorlevel 1 exit /b 1
goto install
:custom_python
"%ATLAS_PYTHON%" -c "import sys, struct; assert sys.platform == 'win32' and sys.version_info[:2] == (3, 12) and struct.calcsize('P') == 8" >nul 2>&1
if errorlevel 1 (
  echo ATLAS: ATLAS_PYTHON must name Windows x64 CPython 3.12 python.exe.
  pause
  exit /b 1
)
if not exist "%ATLAS_VENV%\Scripts\python.exe" "%ATLAS_PYTHON%" -m venv "%ATLAS_VENV%"
if errorlevel 1 exit /b 1
:install
echo Installing pinned dependencies from the bundled wheelhouse. No network downloads.
"%ATLAS_VENV%\Scripts\python.exe" -m pip --isolated install --no-index --disable-pip-version-check --find-links "%ATLAS_WHEELHOUSE%" --requirement "%ATLAS_REQUIREMENTS%"
if errorlevel 1 (
  echo ATLAS: Setup failed. See the error above. Windows x64 CPython 3.12 is required.
  pause
  exit /b 1
)
echo Ready. Open Start ATLAS.cmd. Stop with Ctrl+C in its window.
pause
