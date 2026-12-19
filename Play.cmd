@echo off
setlocal
cd /d "%~dp0"
set "TRIPLE_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%TRIPLE_NODE%" goto launch
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 is required.
  pause
  exit /b 1
)
set "TRIPLE_NODE=node.exe"
:launch
set "PORT=4173"
echo Open http://127.0.0.1:4173/tripleAmeat/ in your WebGL 2 browser.
"%TRIPLE_NODE%" tools\serve.mjs
if errorlevel 1 pause
