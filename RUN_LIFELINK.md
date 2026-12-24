# Running LifeLink Locally on Windows

Complete guide to setting up, diagnosing, starting, and stopping **LifeLink – Karnataka Blood Donor and Blood Bank Connection Platform** on a Windows 10/11 laptop.

---

## 1. Software Requirements

Install the following before first run:

1. **Python 3.11+** (tested with Python 3.13.3) — check **"Add Python to PATH"** during setup:
   - Download: https://www.python.org/downloads/
2. **Node.js 18+ LTS & npm** (tested with Node v22.15.0, npm 11.3.0):
   - Download: https://nodejs.org/
3. **PostgreSQL 16 or 17** (with pgAdmin 4 / `psql` CLI):
   - Download: https://www.postgresql.org/download/windows/

---

## 2. Initial Setup Instructions

1. Open Command Prompt (`cmd`) or PowerShell in the `lifelink` project folder (`c:\Users\Dell\Downloads\users\lifelink`).
2. Verify all prerequisites by double-clicking **`CHECK_LIFELINK.bat`** (or running `CHECK_LIFELINK.bat` in CMD).

---

## 3. Environment Variable Setup

### Backend (`backend/.env`)

If `backend\.env` does not exist yet, copy the template:

```cmd
copy backend\.env.example backend\.env
```

Edit `lifelink\backend\.env` and set your own local values (never commit `.env` to Git):

```env
DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

# Production-aligned PostgreSQL configuration (default)
DB_ENGINE=postgresql
DB_NAME=lifelink_db
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_HOST=localhost
DB_PORT=5432

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CSRF_TRUSTED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### Frontend (`frontend/.env`)

`START_LIFELINK.bat` copies `frontend\.env.example` to `frontend\.env` automatically if missing:

```env
VITE_API_BASE_URL=/api
```

Using `/api` routes API calls and `/ws` WebSocket connections through Vite's local proxy (`vite.config.js`) directly to `http://127.0.0.1:8000` and `ws://127.0.0.1:8000`, avoiding CORS and WebSocket origin issues.

---

## 4. PostgreSQL Setup (Recommended / Default)

1. Ensure the Windows PostgreSQL service is running (e.g., `postgresql-x64-17`):
   ```cmd
   sc query postgresql-x64-17
   ```
   If stopped, start it from an Administrator terminal:
   ```cmd
   net start postgresql-x64-17
   ```
2. Open **SQL Shell (`psql`)** or **pgAdmin 4** as `postgres` and create the database (once only — never delete or reset an existing database):
   ```sql
   CREATE DATABASE lifelink_db;
   ```
   *(Optional dedicated role instead of `postgres`):*
   ```sql
   CREATE USER lifelink_user WITH PASSWORD 'your_strong_password';
   GRANT ALL PRIVILEGES ON DATABASE lifelink_db TO lifelink_user;
   \c lifelink_db
   GRANT ALL ON SCHEMA public TO lifelink_user;
   ```
3. Put the matching `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST=localhost`, and `DB_PORT=5432` into `lifelink\backend\.env`.

### Optional Local SQLite Development Mode

If you want to run quick offline UI evaluation before configuring a PostgreSQL password, you may explicitly opt into SQLite inside your **local `backend\.env`** (without changing `backend\.env.example` or production settings):

```env
DB_ENGINE=sqlite
```

This uses `lifelink\backend\db.sqlite3`. `START_LIFELINK.bat` will clearly display whether PostgreSQL or SQLite mode is active and will **never** silently switch a PostgreSQL configuration to SQLite.

---

## 5. First-Time Dependency Installation

`START_LIFELINK.bat` automatically creates `backend\.venv`, installs `backend\requirements.txt`, and installs `frontend\node_modules` only when missing. You can also install manually:

```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe manage.py migrate
.venv\Scripts\python.exe manage.py seed_dev_data

cd ..\frontend
npm install
```

*(Note: `seed_dev_data` populates clearly labelled Karnataka development sample records. To create a Django superuser for `/admin/`, run `.venv\Scripts\python.exe manage.py createsuperuser`.)*

---

## 6. How to Start the Website (One-Click)

Double-click **`START_LIFELINK.bat`** in the `lifelink` root folder.

What it does automatically:
1. Verifies Python, Node.js, and npm.
2. Activates `backend\.venv` and installs missing dependencies only if needed.
3. Validates `backend\.env`, `frontend\.env`, PostgreSQL/database connectivity, and Django system checks.
4. Applies pending Django migrations if needed.
5. Checks ports `8000` and `5173` so duplicate servers are not started.
6. Starts Django ASGI backend (Daphne for HTTP + Django Channels WebSockets) and React Vite frontend.
7. Waits until both servers and the `/api/` proxy respond with HTTP 200.
8. Automatically opens `http://localhost:5173` in your default browser.

---

## 7. How to Stop the Website

Double-click **`STOP_LIFELINK.bat`** in the `lifelink` root folder.

It reads saved PIDs in `.lifelink-runtime\` and verifies command lines (`config.asgi:application` on port `8000`, `vite.js` on port `5173`) before terminating, ensuring unrelated applications are never stopped.

---

## 8. Application URLs

| Service | Local URL |
|---|---|
| **Frontend Website (React + Vite)** | http://localhost:5173 |
| **Backend Root Status** | http://127.0.0.1:8000 |
| **Backend REST API Index** | http://127.0.0.1:8000/api/ |
| **Django Admin Panel** | http://127.0.0.1:8000/admin/ |
| **WebSocket Notifications** | `ws://localhost:5173/ws/notifications/?token=<JWT>` |
| **WebSocket Chat** | `ws://localhost:5173/ws/chat/<id>/?token=<JWT>` |

---

## 9. Diagnostic Check Script

Double-click **`CHECK_LIFELINK.bat`** anytime to verify:
- Python, Node.js, npm
- Virtual environment & backend packages
- Frontend `node_modules` & Vite build (`npm run build`)
- PostgreSQL service & database connectivity
- Django `manage.py check` & migration state
- Live API and frontend responsiveness

---

## 10. Troubleshooting Common Errors

| Symptom / Error | Likely Cause | Fix |
|---|---|---|
| `DB_PASSWORD` still `your_postgres_password` or authentication failed | PostgreSQL password not set in `backend\.env` | Edit `lifelink\backend\.env` and enter your real PostgreSQL password (or temporarily set `DB_ENGINE=sqlite` for local evaluation). |
| `database "lifelink_db" does not exist` | PostgreSQL is running, but the DB wasn't created yet | Run `psql -U postgres -c "CREATE DATABASE lifelink_db;"` |
| `Cannot reach PostgreSQL at localhost:5432` | PostgreSQL Windows service is stopped or not installed | Start `postgresql-x64-17` via Windows Services or Administrator CMD: `net start postgresql-x64-17`. |
| `Port 8000` or `Port 5173 is already in use` | Previous session left an orphan server or another app uses that port | Double-click `STOP_LIFELINK.bat`, or check PID via `netstat -ano \| findstr :8000`. |
| Browser shows blank data / API `502` or network error | Backend crashed on startup or `.env` mismatch | Check `.lifelink-runtime\backend.err.log` and run `CHECK_LIFELINK.bat`. |
| WebSockets disconnected (`ChatWindow` falls back to polling) | Backend started with WSGI `runserver` instead of Daphne ASGI | Always start via `START_LIFELINK.bat` (uses `daphne` + `config.asgi:application`). |
| Frontend opens at `http://localhost:5173` without seeded demo data | New database migrated without running `seed_dev_data` | Run `backend\.venv\Scripts\python.exe backend\manage.py seed_dev_data`. |
