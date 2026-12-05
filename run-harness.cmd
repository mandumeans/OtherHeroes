@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "PROJECT_DIR=%~dp0"
if "!PROJECT_DIR:~-1!"=="\" set "PROJECT_DIR=!PROJECT_DIR:~0,-1!"

set "AGY_BIN=%LOCALAPPDATA%\agy\bin\agy.exe"
if not exist "!AGY_BIN!" set "AGY_BIN=agy"

set "HERDR_BIN=%LOCALAPPDATA%\Programs\Herdr\bin\herdr.exe"
if not exist "!HERDR_BIN!" set "HERDR_BIN=herdr"

rem 1) Already inside a Herdr pane (HERDR_ENV=1): launch coordinator agy directly
if "%HERDR_ENV%"=="1" (
    cd /d "!PROJECT_DIR!"
    "!AGY_BIN!" --model gemini-4-carbon-high --dangerously-skip-permissions %*
    if errorlevel 1 pause
    exit /b !ERRORLEVEL!
)

rem 2) Verify Herdr binary exists
if not exist "!HERDR_BIN!" (
    where herdr >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Herdr binary not found. Install it first:
        echo   powershell -ExecutionPolicy Bypass -c "irm https://herdr.dev/install.ps1 | iex"
        pause
        exit /b 1
    )
)

rem 3) Ensure OtherHeroes workspace exists & is focused when Herdr server is running
powershell -NoProfile -ExecutionPolicy Bypass -File "!PROJECT_DIR!\.agents\herdr-launch.ps1" -ProjectDir "!PROJECT_DIR!" -WorkspaceLabel "OtherHeroes"

rem 4) Open/attach Herdr inside Windows Terminal (or fallback to current console)
where wt.exe >nul 2>&1
if not errorlevel 1 (
    start "" wt.exe -d "!PROJECT_DIR!" --title "Herdr - OtherHeroes" "!HERDR_BIN!"
    exit /b 0
)

cd /d "!PROJECT_DIR!"
"!HERDR_BIN!"
if errorlevel 1 pause
