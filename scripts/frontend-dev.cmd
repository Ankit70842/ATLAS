@echo off
setlocal
cd /d "%~dp0..\frontend" || exit /b 1
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo ATLAS: Install Node.js 22 LTS and reopen the terminal.
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  echo ATLAS: Frontend dependencies are missing. From the project root run:
  echo   npm.cmd --prefix frontend ci
  exit /b 1
)
call npm.cmd run dev -- %*
exit /b %errorlevel%
