"""LifeLink local server lifecycle helper (start / stop / readiness / duplicate safety)."""
import argparse
import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / 'backend'
FRONTEND_DIR = ROOT_DIR / 'frontend'
RUNTIME_DIR = ROOT_DIR / '.lifelink-runtime'
VENV_PYTHON = BACKEND_DIR / '.venv' / 'Scripts' / 'python.exe'
VITE_SCRIPT = FRONTEND_DIR / 'node_modules' / 'vite' / 'bin' / 'vite.js'

BACKEND_PID_FILE = RUNTIME_DIR / 'backend.pid'
FRONTEND_PID_FILE = RUNTIME_DIR / 'frontend.pid'
BACKEND_LOG = RUNTIME_DIR / 'backend.log'
BACKEND_ERR_LOG = RUNTIME_DIR / 'backend.err.log'
FRONTEND_LOG = RUNTIME_DIR / 'frontend.log'
FRONTEND_ERR_LOG = RUNTIME_DIR / 'frontend.err.log'

BACKEND_URL = 'http://127.0.0.1:8000'
BACKEND_API_URL = 'http://127.0.0.1:8000/api/'
FRONTEND_URL = 'http://localhost:5173'
FRONTEND_PROXY_API_URL = 'http://localhost:5173/api/'


def is_port_listening(port, hosts=('127.0.0.1', '::1', 'localhost')):
    for host in hosts:
        try:
            with socket.create_connection((host, port), timeout=1.0):
                return True
        except OSError:
            continue
    return False


def get_listening_pids(port):
    """Return PIDs currently listening on the given local TCP port on Windows."""
    try:
        proc = subprocess.run(
            [
                'powershell',
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-Command',
                f"Get-NetTCPConnection -LocalPort {int(port)} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique",
            ],
            capture_output=True,
            text=True,
            timeout=6,
        )
        pids = []
        for line in proc.stdout.splitlines():
            line = line.strip()
            if line.isdigit():
                pids.append(int(line))
        return pids
    except Exception:
        return []


def get_process_cmdline(pid):
    try:
        proc = subprocess.run(
            [
                'powershell',
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-Command',
                f"(Get-CimInstance Win32_Process -Filter 'ProcessId = {int(pid)}' -ErrorAction SilentlyContinue).CommandLine",
            ],
            capture_output=True,
            text=True,
            timeout=6,
        )
        return proc.stdout.strip()
    except Exception:
        return ''


def is_pid_running(pid):
    try:
        proc = subprocess.run(
            ['tasklist', '/FI', f'PID eq {int(pid)}', '/NH'],
            capture_output=True,
            text=True,
            timeout=5,
        )
        return str(pid) in proc.stdout
    except Exception:
        return False


_DIRECT_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def http_get_json(url, timeout=2.0):
    req = urllib.request.Request(url, method='GET')
    with _DIRECT_OPENER.open(req, timeout=timeout) as resp:
        body = resp.read().decode('utf-8', errors='replace')
        return resp.status, json.loads(body)


def http_get_status(url, timeout=2.0):
    req = urllib.request.Request(url, method='GET')
    with _DIRECT_OPENER.open(req, timeout=timeout) as resp:
        return resp.status


def print_log_tail(path, title, max_lines=30):
    if not path.exists():
        return
    text = path.read_text(encoding='utf-8', errors='replace').strip()
    if not text:
        return
    lines = text.splitlines()[-max_lines:]
    print(f'\n--- {title} ({path.name}) ---')
    for line in lines:
        print(line)


def spawn_detached(cmd, cwd, out_path, err_path):
    RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
    out_f = open(out_path, 'w', encoding='utf-8', errors='replace')
    err_f = open(err_path, 'w', encoding='utf-8', errors='replace')
    flags = 0
    if os.name == 'nt':
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    env = os.environ.copy()
    env['NO_PROXY'] = 'localhost,127.0.0.1'
    env['no_proxy'] = 'localhost,127.0.0.1'
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            stdout=out_f,
            stderr=err_f,
            stdin=subprocess.DEVNULL,
            env=env,
            creationflags=flags,
            close_fds=True,
        )
        return proc
    finally:
        out_f.close()
        err_f.close()


def ensure_backend_started():
    if is_port_listening(8000, ('127.0.0.1',)):
        try:
            code, data = http_get_json(BACKEND_API_URL, timeout=2.5)
            if code == 200 and str(data.get('service', '')).startswith('LifeLink'):
                print(f'[OK]   LifeLink backend is already running at {BACKEND_URL} (skipping duplicate launch).')
                return True
        except Exception:
            pass
        pids = get_listening_pids(8000)
        print('[FAIL] Port 8000 is already occupied by another process that is not LifeLink API.')
        print(f'       Owning PID(s): {pids or "unknown"}')
        print('       Fix command  : netstat -ano | findstr :8000   (stop conflicting process or run STOP_LIFELINK.bat)')
        return False

    print(f'[INFO] Starting Django ASGI backend (Daphne) at {BACKEND_URL}...')
    proc = spawn_detached(
        [str(VENV_PYTHON), '-m', 'daphne', '-b', '127.0.0.1', '-p', '8000', 'config.asgi:application'],
        BACKEND_DIR,
        BACKEND_LOG,
        BACKEND_ERR_LOG,
    )
    BACKEND_PID_FILE.write_text(str(proc.pid), encoding='ascii')

    for _ in range(30):
        if proc.poll() is not None:
            print(f'[FAIL] Django backend exited early with exit code {proc.returncode}.')
            print_log_tail(BACKEND_ERR_LOG, 'Backend stderr')
            print_log_tail(BACKEND_LOG, 'Backend stdout')
            BACKEND_PID_FILE.unlink(missing_ok=True)
            return False
        try:
            code, data = http_get_json(BACKEND_API_URL, timeout=2.0)
            if code == 200 and data.get('status') == 'ok':
                print(f'[OK]   Django backend is live at {BACKEND_API_URL} (PID {proc.pid}, DB: {data.get("database")})')
                return True
        except Exception:
            pass
        time.sleep(1)

    print(f'[FAIL] Django backend did not become ready at {BACKEND_API_URL} within 30 seconds.')
    print_log_tail(BACKEND_ERR_LOG, 'Backend stderr')
    print_log_tail(BACKEND_LOG, 'Backend stdout')
    return False


def ensure_frontend_started():
    if is_port_listening(5173, ('localhost', '127.0.0.1', '::1')):
        try:
            page_code = http_get_status(FRONTEND_URL, timeout=2.5)
            api_code, api_data = http_get_json(FRONTEND_PROXY_API_URL, timeout=2.5)
            if page_code == 200 and api_code == 200 and api_data.get('status') == 'ok':
                print(f'[OK]   LifeLink frontend is already running at {FRONTEND_URL} (skipping duplicate launch).')
                return True
        except Exception:
            pass
        pids = get_listening_pids(5173)
        print('[FAIL] Port 5173 is already occupied by another process or unresponsive.')
        print(f'       Owning PID(s): {pids or "unknown"}')
        print('       Fix command  : netstat -ano | findstr :5173   (or run STOP_LIFELINK.bat)')
        return False

    print(f'[INFO] Starting React Vite frontend at {FRONTEND_URL}...')
    proc = spawn_detached(
        ['node', str(VITE_SCRIPT), '--port', '5173'],
        FRONTEND_DIR,
        FRONTEND_LOG,
        FRONTEND_ERR_LOG,
    )
    FRONTEND_PID_FILE.write_text(str(proc.pid), encoding='ascii')

    for _ in range(30):
        if proc.poll() is not None:
            print(f'[FAIL] React Vite frontend exited early with exit code {proc.returncode}.')
            print_log_tail(FRONTEND_ERR_LOG, 'Frontend stderr')
            print_log_tail(FRONTEND_LOG, 'Frontend stdout')
            FRONTEND_PID_FILE.unlink(missing_ok=True)
            return False
        try:
            page_code = http_get_status(FRONTEND_URL, timeout=2.0)
            api_code, api_data = http_get_json(FRONTEND_PROXY_API_URL, timeout=2.0)
            if page_code == 200 and api_code == 200 and api_data.get('status') == 'ok':
                print(f'[OK]   React frontend & Vite /api proxy are live at {FRONTEND_URL} (PID {proc.pid})')
                return True
        except Exception:
            pass
        time.sleep(1)

    print(f'[FAIL] React frontend did not become ready at {FRONTEND_URL} within 30 seconds.')
    print_log_tail(FRONTEND_ERR_LOG, 'Frontend stderr')
    print_log_tail(FRONTEND_LOG, 'Frontend stdout')
    return False


def stop_target(pid_file, label, signature, port):
    stopped_pids = set()
    if pid_file.exists():
        raw = pid_file.read_text(encoding='ascii', errors='ignore').strip()
        if raw.isdigit():
            pid = int(raw)
            if is_pid_running(pid):
                cmdline = get_process_cmdline(pid)
                if signature in cmdline and str(ROOT_DIR).lower() in cmdline.lower():
                    subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'], capture_output=True)
                    print(f'[OK]   Stopped {label} (PID {pid}).')
                    stopped_pids.add(pid)
                elif signature in cmdline:
                    subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'], capture_output=True)
                    print(f'[OK]   Stopped {label} (PID {pid}).')
                    stopped_pids.add(pid)
                else:
                    print(f'[SKIP] PID {pid} no longer matches {label}; leaving unrelated process untouched.')
            else:
                print(f'[INFO] {label} saved PID {pid} was already stopped.')
        pid_file.unlink(missing_ok=True)

    # Also clean up any LifeLink listener on that port if its PID file was removed
    for pid in get_listening_pids(port):
        if pid in stopped_pids:
            continue
        cmdline = get_process_cmdline(pid)
        if str(ROOT_DIR).lower() in cmdline.lower() and signature in cmdline:
            subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'], capture_output=True)
            print(f'[OK]   Stopped LifeLink {label} listener on port {port} (PID {pid}).')
            stopped_pids.add(pid)

    if not stopped_pids and not is_port_listening(port):
        print(f'[INFO] {label} is not running.')
    elif not stopped_pids and is_port_listening(port):
        print(f'[SKIP] Port {port} is held by a non-LifeLink process; leaving it untouched.')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['start', 'stop'])
    args = parser.parse_args()

    if args.action == 'start':
        if not ensure_backend_started():
            return 1
        if not ensure_frontend_started():
            return 1
        return 0

    stop_target(BACKEND_PID_FILE, 'LifeLink Backend (Daphne :8000)', 'config.asgi:application', 8000)
    stop_target(FRONTEND_PID_FILE, 'LifeLink Frontend (Vite :5173)', 'vite.js', 5173)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
