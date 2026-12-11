@echo off
title SocialSatisficing2023 - Interactive Web GUI
cd /d "%~dp0"

set "PY_CMD="
if exist "%LOCALAPPDATA%\Programs\Python\Python313\python.exe" (
    set "PY_CMD=%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
) else if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
    set "PY_CMD=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
) else (
    where python >nul 2>nul
    if %errorlevel%==0 (
        set "PY_CMD=python"
    )
)

if "%PY_CMD%"=="" (
    echo [ERROR] Python tidak ditemukan. Pastikan Python 3 sudah terpasang.
    pause
    exit /b 1
)

echo Menggunakan Python: %PY_CMD%
"%PY_CMD%" run_gui.py
pause
