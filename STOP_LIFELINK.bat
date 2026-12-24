@echo off
setlocal EnableExtensions

cd /d "%~dp0"
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "VENV_PYTHON=%ROOT_DIR%\backend\.venv\Scripts\python.exe"

set "NO_PAUSE=0"
for %%A in (%*) do (
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
)

echo.
echo ========================================================================
echo   LifeLink Karnataka - Safe Server Stop
echo ========================================================================
echo.

if exist "%VENV_PYTHON%" (
    "%VENV_PYTHON%" "%ROOT_DIR%\scripts\server_control.py" stop
) else (
    python "%ROOT_DIR%\scripts\server_control.py" stop
)

echo.
if "%NO_PAUSE%"=="0" pause
exit /b 0
