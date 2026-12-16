@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title Worldwatch - Connect Telegram
if exist ".cache\node-v24.24.0-win-x64\node.exe" set "PATH=%~dp0.cache\node-v24.24.0-win-x64;%PATH%"
node.exe -e "const [major,minor] = process.versions.node.split('.').map(Number); process.exit((major === 24 && minor >= 14) || major === 26 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
    echo Install Node.js 24.14 or newer in the 24.x series, or Node.js 26.x, and reopen this launcher.
    pause
    exit /b 1
)
node.exe "scripts\connect-telegram.mjs"
if errorlevel 1 (
    pause
    exit /b 1
)
pause
