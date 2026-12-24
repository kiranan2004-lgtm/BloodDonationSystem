@echo off
setlocal EnableExtensions

cd /d "%~dp0"
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "FRONTEND_DIR=%ROOT_DIR%\frontend"
set "RUNTIME_DIR=%ROOT_DIR%\.lifelink-runtime"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "VENV_PYTHON=%VENV_DIR%\Scripts\python.exe"
set "VENV_PIP=%VENV_DIR%\Scripts\pip.exe"
set "VITE_SCRIPT=%FRONTEND_DIR%\node_modules\vite\bin\vite.js"

set "NO_BROWSER=0"
set "NO_PAUSE=0"
for %%A in (%*) do (
    if /I "%%~A"=="--no-browser" set "NO_BROWSER=1"
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
)

set "NO_PROXY=localhost,127.0.0.1"
set "no_proxy=localhost,127.0.0.1"

if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%"

echo.
echo ========================================================================
echo   LifeLink Karnataka - One-Click Windows Launcher
echo ========================================================================
echo.

REM 1. Check Python
where python >nul 2>&1
if errorlevel 1 (
    call :fail "Python is not installed or not on PATH." "Python 3.11+ is required for the Django backend." "Install Python from https://www.python.org/downloads/ and check 'Add Python to PATH'."
    exit /b 1
)
for /f "delims=" %%V in ('python --version 2^>^&1') do set "PY_VER=%%V"
echo [OK]   %PY_VER% detected.

REM 2. Check Node.js and npm
where node >nul 2>&1
if errorlevel 1 (
    call :fail "Node.js is not installed or not on PATH." "Node.js 18+ and npm are required for the React Vite frontend." "Install Node.js LTS from https://nodejs.org/ and reopen your terminal."
    exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
    call :fail "npm is not installed or not on PATH." "npm is required to install and run the React frontend." "Reinstall Node.js LTS from https://nodejs.org/."
    exit /b 1
)
for /f "delims=" %%V in ('node --version 2^>^&1') do set "NODE_VER=%%V"
for /f "delims=" %%V in ('cmd /c npm --version 2^>^&1') do set "NPM_VER=%%V"
echo [OK]   Node.js %NODE_VER% and npm %NPM_VER% detected.

REM 3. Check or create virtual environment
if not exist "%VENV_PYTHON%" (
    echo [INFO] Backend virtual environment not found. Creating backend\.venv...
    python -m venv "%VENV_DIR%"
    if errorlevel 1 (
        call :fail "Failed to create Python virtual environment." "python -m venv could not initialize backend\.venv." "Check disk permissions or run: python -m venv backend\.venv"
        exit /b 1
    )
)
echo [OK]   Backend virtual environment ready at backend\.venv

REM 4. Activate virtual environment
call "%VENV_DIR%\Scripts\activate.bat"
if errorlevel 1 (
    call :fail "Could not activate backend\.venv." "Activation script failed." "Recreate venv with: python -m venv backend\.venv"
    exit /b 1
)

REM 5. Install missing backend packages only when necessary
"%VENV_PYTHON%" -c "import django, rest_framework, rest_framework_simplejwt, corsheaders, psycopg2, dj_database_url, dotenv, channels, daphne" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Missing backend dependencies detected. Running pip install -r backend\requirements.txt...
    "%VENV_PIP%" install -r "%BACKEND_DIR%\requirements.txt"
    if errorlevel 1 (
        call :fail "Backend dependency installation failed." "pip could not install packages from backend\requirements.txt." "Check your internet connection and run: backend\.venv\Scripts\pip.exe install -r backend\requirements.txt"
        exit /b 1
    )
    echo [OK]   Backend dependencies installed.
) else (
    echo [OK]   Backend Python dependencies already installed.
)

REM 6. Install missing frontend dependencies only when necessary
if not exist "%VITE_SCRIPT%" (
    echo [INFO] Frontend dependencies missing. Running npm install in frontend\...
    pushd "%FRONTEND_DIR%"
    call npm install
    set "NPM_ERR=%ERRORLEVEL%"
    popd
    if not "%NPM_ERR%"=="0" (
        call :fail "Frontend dependency installation failed." "npm install returned exit code %NPM_ERR%." "Check network/registry access and run: cd frontend && npm install"
        exit /b 1
    )
    echo [OK]   Frontend dependencies installed.
) else (
    echo [OK]   Frontend Node dependencies already installed.
)

REM 7. Environment configuration checks
if not exist "%BACKEND_DIR%\.env" (
    if exist "%BACKEND_DIR%\.env.example" (
        copy /Y "%BACKEND_DIR%\.env.example" "%BACKEND_DIR%\.env" >nul
        call :fail "backend\.env was missing and has now been created from backend\.env.example." "PostgreSQL credentials (DB_PASSWORD) and DJANGO_SECRET_KEY must be configured before starting." "Edit lifelink\backend\.env, set your PostgreSQL DB_PASSWORD and DJANGO_SECRET_KEY, then re-run START_LIFELINK.bat."
        exit /b 1
    ) else (
        call :fail "Neither backend\.env nor backend\.env.example was found." "Backend configuration is missing." "Restore backend\.env.example or create backend\.env manually."
        exit /b 1
    )
)
echo [OK]   backend\.env found.

if not exist "%FRONTEND_DIR%\.env" (
    if exist "%FRONTEND_DIR%\.env.example" (
        copy /Y "%FRONTEND_DIR%\.env.example" "%FRONTEND_DIR%\.env" >nul
        echo [INFO] Created frontend\.env from frontend\.env.example.
    )
)
echo [OK]   frontend\.env found.

REM 8. PostgreSQL / Database connectivity + migration state check
echo.
echo [INFO] Checking database connectivity and migrations...
"%VENV_PYTHON%" "%ROOT_DIR%\scripts\db_diagnostic.py" --mode=start
set "DB_STATUS=%ERRORLEVEL%"
if "%DB_STATUS%"=="1" (
    call :fail_plain "Database readiness check failed. See exact details and fix command above."
    exit /b 1
)
if "%DB_STATUS%"=="2" (
    echo [INFO] Applying pending Django database migrations...
    pushd "%BACKEND_DIR%"
    "%VENV_PYTHON%" manage.py migrate --noinput
    set "MIGRATE_ERR=%ERRORLEVEL%"
    popd
    if not "%MIGRATE_ERR%"=="0" (
        call :fail "Django migration failed." "manage.py migrate exited with an error." "Run inside backend\: .venv\Scripts\python.exe manage.py migrate"
        exit /b 1
    )
    echo [OK]   Database migrations applied cleanly.
)

REM 9. Django system check
pushd "%BACKEND_DIR%"
"%VENV_PYTHON%" manage.py check >nul
set "CHK_ERR=%ERRORLEVEL%"
if not "%CHK_ERR%"=="0" (
    "%VENV_PYTHON%" manage.py check
    popd
    call :fail "Django system check failed." "Project settings or URLs have configuration errors." "Inspect output above and fix configuration errors."
    exit /b 1
)
popd
echo [OK]   Django system check passed.

REM 10. Start Backend and Frontend safely (duplicate-aware + readiness checks)
echo.
"%VENV_PYTHON%" "%ROOT_DIR%\scripts\server_control.py" start
if errorlevel 1 (
    call :fail_plain "Server startup did not complete cleanly. Review the logs above before retrying."
    exit /b 1
)

echo.
echo ========================================================================
echo   LifeLink Karnataka is RUNNING!
echo ========================================================================
echo   Frontend URL     : http://localhost:5173
echo   Backend URL      : http://127.0.0.1:8000
echo   Backend API      : http://127.0.0.1:8000/api/
echo   Django Admin     : http://127.0.0.1:8000/admin/
echo   Runtime Logs     : %RUNTIME_DIR%
echo   Stop Command     : Double-click STOP_LIFELINK.bat
echo ========================================================================
echo.

if "%NO_BROWSER%"=="0" (
    echo [INFO] Opening http://localhost:5173 in your default browser...
    start "" "http://localhost:5173"
) else (
    echo [INFO] Browser auto-launch skipped via --no-browser.
)

if "%NO_PAUSE%"=="0" (
    echo Press any key to close this status window - servers stay running in the background.
    pause >nul
)
exit /b 0

:fail
echo.
echo [ERROR] %~1
echo         Likely reason : %~2
echo         Fix command   : %~3
echo.
echo Website was NOT opened because startup did not succeed.
if "%NO_PAUSE%"=="0" pause
exit /b 1

:fail_plain
echo.
echo [ERROR] %~1
echo.
echo Website was NOT opened because startup did not succeed.
if "%NO_PAUSE%"=="0" pause
exit /b 1
