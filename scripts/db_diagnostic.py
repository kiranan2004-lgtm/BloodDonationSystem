"""LifeLink database, environment, and migration diagnostic helper for Windows batch scripts."""
import argparse
import os
import socket
import subprocess
import sys
from pathlib import Path

from dotenv import dotenv_values

BACKEND_DIR = Path(__file__).resolve().parent.parent / 'backend'
ENV_FILE = BACKEND_DIR / '.env'


def check_postgres_service_windows():
    """Return Windows PostgreSQL service name and status if installed."""
    try:
        proc = subprocess.run(
            [
                'powershell',
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-Command',
                "Get-Service *postgres* -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object { \"$($_.Name)|$($_.Status)\" }",
            ],
            capture_output=True,
            text=True,
            timeout=8,
        )
        output = proc.stdout.strip()
        if output and '|' in output:
            name, status = output.split('|', 1)
            return name.strip(), status.strip()
    except Exception:
        pass
    return None, None


def is_port_open(host, port, timeout=2.5):
    try:
        with socket.create_connection((host, int(port)), timeout=timeout):
            return True
    except OSError:
        return False


def main():
    parser = argparse.ArgumentParser(description='Check LifeLink database and migration readiness.')
    parser.add_argument('--mode', choices=['start', 'check'], default='start')
    args = parser.parse_args()

    if not ENV_FILE.exists():
        print('[FAIL] backend\\.env does not exist.')
        print('       Likely reason: Initial environment configuration has not been created yet.')
        print('       Fix command  : copy backend\\.env.example backend\\.env')
        return 1

    env_map = dotenv_values(ENV_FILE)
    db_engine = (os.getenv('DB_ENGINE') or env_map.get('DB_ENGINE') or 'postgresql').strip().lower()
    database_url = (os.getenv('DATABASE_URL') or env_map.get('DATABASE_URL') or '').strip()
    db_host = (os.getenv('DB_HOST') or env_map.get('DB_HOST') or 'localhost').strip()
    db_port = (os.getenv('DB_PORT') or env_map.get('DB_PORT') or '5432').strip()
    db_name = (os.getenv('DB_NAME') or env_map.get('DB_NAME') or 'lifelink_db').strip()
    db_user = (os.getenv('DB_USER') or env_map.get('DB_USER') or 'postgres').strip()
    db_password = os.getenv('DB_PASSWORD') if 'DB_PASSWORD' in os.environ else (env_map.get('DB_PASSWORD') or '')

    pg_service_name, pg_service_status = check_postgres_service_windows()
    using_postgres = bool(database_url.startswith('postgres')) or (not database_url and db_engine != 'sqlite')

    if using_postgres:
        print(f'[INFO] Configured database engine : PostgreSQL ({db_user}@{db_host}:{db_port}/{db_name})')
        if pg_service_name:
            print(f'[INFO] Windows PostgreSQL service : {pg_service_name} ({pg_service_status})')
        else:
            print('[WARN] Windows PostgreSQL service : Not detected via Get-Service *postgres*')

        if pg_service_name and pg_service_status.lower() != 'running':
            print(f'[FAIL] PostgreSQL service "{pg_service_name}" is not running (status: {pg_service_status}).')
            print('       Likely reason: The PostgreSQL Windows service is stopped.')
            print(f'       Fix command  : net start {pg_service_name}   (run PowerShell/CMD as Administrator)')
            return 1

        if not is_port_open(db_host, db_port):
            print(f'[FAIL] Cannot reach PostgreSQL at {db_host}:{db_port}.')
            print('       Likely reason: PostgreSQL is not installed, stopped, or listening on a different port.')
            print('       Fix steps    : Install PostgreSQL 16/17 or start the PostgreSQL service and verify DB_HOST/DB_PORT in backend\\.env.')
            return 1

        if not database_url and (not db_password or db_password == 'your_postgres_password'):
            print('[FAIL] PostgreSQL password is not configured in backend\\.env.')
            print('       Likely reason: DB_PASSWORD is still empty or set to the example placeholder "your_postgres_password".')
            print('       Fix action   : Open lifelink\\backend\\.env and set DB_PASSWORD to your PostgreSQL password.')
            print('                      (Optional local dev mode: set DB_ENGINE=sqlite in backend\\.env — see RUN_LIFELINK.md.)')
            return 1
    else:
        sqlite_path = BACKEND_DIR / 'db.sqlite3'
        print(f'[INFO] Configured database engine : SQLite development mode ({sqlite_path})')
        if pg_service_name:
            print(f'[INFO] Windows PostgreSQL service : {pg_service_name} ({pg_service_status}) [not active in .env]')
        else:
            print('[INFO] Windows PostgreSQL service : Not installed or not detected')

    sys.path.insert(0, str(BACKEND_DIR))
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

    try:
        import django
        from django.db import OperationalError, connection
        from django.db.migrations.executor import MigrationExecutor

        django.setup()
        connection.ensure_connection()
        print('[OK]   Database connection succeeded.')

        executor = MigrationExecutor(connection)
        plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
        if plan:
            print(f'[WARN] Pending Django migrations detected: {len(plan)} migration(s) unapplied.')
            return 2
        print('[OK]   All Django database migrations are applied.')
        return 0
    except OperationalError as exc:
        err_text = str(exc).strip()
        print(f'[FAIL] Database connection failed: {err_text}')
        lower_err = err_text.lower()
        if 'does not exist' in lower_err:
            print(f'       Likely reason: PostgreSQL database "{db_name}" has not been created yet.')
            print(f'       Fix SQL      : CREATE DATABASE {db_name};')
            print(f'       Fix command  : psql -U {db_user} -h {db_host} -p {db_port} -c "CREATE DATABASE {db_name};"')
        elif 'password authentication failed' in lower_err or 'no password supplied' in lower_err:
            print(f'       Likely reason: DB_USER ("{db_user}") or DB_PASSWORD in backend\\.env does not match PostgreSQL.')
            print('       Fix action   : Update DB_USER / DB_PASSWORD in lifelink\\backend\\.env and verify pgAdmin/psql login.')
        else:
            print('       Likely reason: PostgreSQL server rejected the connection or configuration is incomplete.')
            print('       Fix action   : Inspect lifelink\\backend\\.env and verify PostgreSQL service status.')
        return 1
    except Exception as exc:
        print(f'[FAIL] Django database initialization error: {exc}')
        print('       Fix command  : backend\\.venv\\Scripts\\python.exe backend\\manage.py check')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
