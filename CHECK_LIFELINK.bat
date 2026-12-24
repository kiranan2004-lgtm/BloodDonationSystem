@echo off
setlocal EnableExtensions

cd /d "%~dp0"
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "FRONTEND_DIR=%ROOT_DIR%\frontend"
set "VENV_PYTHON=%BACKEND_DIR%\.venv\Scripts\python.exe"
set "FAILED_COUNT=0"

set "NO_PAUSE=0"
for %%A in (%*) do (
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
)

echo.
echo ========================================================================
echo   LifeLink Karnataka - System Diagnostic Check
echo ========================================================================
echo.

REM 1. Python
where python >nul 2>&1
if errorlevel 1 (
    echo [FAIL] Python not found on PATH.
    set /a FAILED_COUNT+=1
) else (
    for /f "delims=" %%V in ('python --version 2^>^&1') do echo [PASS] %%V
)

REM 2. Node.js & npm
where node >nul 2>&1
if errorlevel 1 (
    echo [FAIL] Node.js not found on PATH.
    set /a FAILED_COUNT+=1
) else (
    for /f "delims=" %%V in ('node --version 2^>^&1') do echo [PASS] Node.js %%V
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [FAIL] npm not found on PATH.
    set /a FAILED_COUNT+=1
) else (
    for /f "delims=" %%V in ('cmd /c npm --version 2^>^&1') do echo [PASS] npm %%V
)

REM 3. Backend .venv and dependencies
if not exist "%VENV_PYTHON%" (
    echo [FAIL] Backend virtual environment missing at backend\.venv
    set /a FAILED_COUNT+=1
) else (
    echo [PASS] Backend virtual environment present at backend\.venv
    "%VENV_PYTHON%" -c "import django, rest_framework, rest_framework_simplejwt, corsheaders, psycopg2, dj_database_url, dotenv, channels, daphne" >nul 2>&1
    if errorlevel 1 (
        echo [FAIL] One or more backend packages in requirements.txt are missing.
        set /a FAILED_COUNT+=1
    ) else (
        echo [PASS] All required backend Python packages imported successfully.
    )
)

REM 4. Frontend dependencies
if not exist "%FRONTEND_DIR%\node_modules\vite\bin\vite.js" (
    echo [FAIL] Frontend node_modules missing or incomplete ^(run npm install in frontend^).
    set /a FAILED_COUNT+=1
) else (
    echo [PASS] Frontend node_modules and Vite detected.
)

REM 5. Environment files
if not exist "%BACKEND_DIR%\.env" (
    echo [FAIL] backend\.env missing ^(copy backend\.env.example to backend\.env^).
    set /a FAILED_COUNT+=1
) else (
    echo [PASS] backend\.env found.
)

if not exist "%FRONTEND_DIR%\.env" (
    echo [WARN] frontend\.env missing ^(Api client will default to /api; copy frontend\.env.example recommended^).
) else (
    echo [PASS] frontend\.env found.
)

REM 6. Database connectivity, PostgreSQL check & migrations
if exist "%VENV_PYTHON%" (
    echo.
    echo --- Database ^& Migrations ---
    "%VENV_PYTHON%" "%ROOT_DIR%\scripts\db_diagnostic.py" --mode=check
    if errorlevel 2 (
        echo [WARN] Pending migrations exist. Run: backend\.venv\Scripts\python.exe backend\manage.py migrate
    ) else if errorlevel 1 (
        set /a FAILED_COUNT+=1
    )

    echo.
    echo --- Django System Check ---
    pushd "%BACKEND_DIR%"
    "%VENV_PYTHON%" manage.py check
    if errorlevel 1 (
        echo [FAIL] Django manage.py check failed.
        set /a FAILED_COUNT+=1
    ) else (
        echo [PASS] Django configuration check passed.
    )
    popd
)

REM 7. Frontend production build verification
echo.
echo --- Frontend Build Check ---
if exist "%FRONTEND_DIR%\node_modules\vite\bin\vite.js" (
    pushd "%FRONTEND_DIR%"
    call npm run build
    if errorlevel 1 (
        echo [FAIL] Frontend Vite build failed.
        set /a FAILED_COUNT+=1
    ) else (
        echo [PASS] Frontend Vite build succeeded.
    )
    popd
) else (
    echo [SKIP] Frontend build skipped because node_modules is missing.
)

REM 8. Live server & API availability check
echo.
echo --- Live Server Availability ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:NO_PROXY='localhost,127.0.0.1'; try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/' -TimeoutSec 2; Write-Host \"[PASS] Backend API live at http://127.0.0.1:8000/api/ (DB: $($r.database), status: $($r.status))\" } catch { Write-Host '[INFO] Backend API not currently running at http://127.0.0.1:8000/api/ (start with START_LIFELINK.bat).' }"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:NO_PROXY='localhost,127.0.0.1'; try { $r = Invoke-WebRequest -Uri 'http://localhost:5173/' -UseBasicParsing -TimeoutSec 2; Write-Host \"[PASS] Frontend dev server live at http://localhost:5173 (HTTP $($r.StatusCode))\" } catch { Write-Host '[INFO] Frontend dev server not currently running at http://localhost:5173 (start with START_LIFELINK.bat).' }"

echo.
echo ========================================================================
if "%FAILED_COUNT%"=="0" (
    echo   Diagnostic Result: READY ^(0 critical failures^)
) else (
    echo   Diagnostic Result: %FAILED_COUNT% FAILURE^(S^) DETECTED
)
echo ========================================================================
echo.

if "%NO_PAUSE%"=="0" pause
if not "%FAILED_COUNT%"=="0" exit /b 1
exit /b 0
