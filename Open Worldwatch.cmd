@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title Worldwatch
if exist ".cache\node-v24.24.0-win-x64\node.exe" set "PATH=%~dp0.cache\node-v24.24.0-win-x64;%PATH%"
node.exe -e "const [major,minor] = process.versions.node.split('.').map(Number); process.exit((major === 24 && minor >= 14) || major === 26 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
    echo Install Node.js 24.14 or newer in the 24.x series, or Node.js 26.x, and reopen this launcher.
    pause
    exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
    echo Run npm ci in this folder, then reopen this launcher.
    pause
    exit /b 1
)
set "URL=http://127.0.0.1:4173/"
set "VIEW=/"
if /i "%~1"=="history" (
    set "VIEW=/?history=1"
    set "URL=http://127.0.0.1:4173/?history=1"
)
if /i "%~1"=="conflicts" (
    set "VIEW=/?conflicts=1&welcome=0&intro=0"
    set "URL=http://127.0.0.1:4173/?conflicts=1&welcome=0&intro=0"
)
if /i "%~1"=="territory" (
    set "VIEW=/?conflicts=1&territory=1&welcome=0&intro=0"
    set "URL=http://127.0.0.1:4173/?conflicts=1&territory=1&welcome=0&intro=0"
)
curl.exe -fs --noproxy "*" --connect-timeout 2 --max-time 60 "%URL%" | findstr.exe /L /C:"Worldwatch" >nul
if not errorlevel 1 (
    start "" "%URL%"
    exit /b 0
)
echo Starting Worldwatch at "%URL%"
echo Keep this window open while using the app. Close it to stop the server.
node.exe "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 4173 --strictPort --open "%VIEW%"
if errorlevel 1 (
    echo The server could not start. Check the message above.
    pause
    exit /b 1
)
