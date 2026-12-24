# LifeLink 2.0 — Karnataka District-Based Blood Donor & Blood Bank Platform

LifeLink 2.0 is a full-stack healthcare coordination platform operating exclusively across all **31 districts of Karnataka, India**, connecting voluntary blood donors, patients/families in need, verified blood banks, and platform administrators (with 5-language support: English, Hindi, Kannada, Tamil, and Telugu).

> **Portfolio Demonstration Notice:** LifeLink is a portfolio demonstration. Sample records are for testing only. This platform is not an emergency medical service.
>
> **Critical Medical Safety Notice:** Location proximity and blood-group filtering are preliminary discovery aids only and do not establish transfusion compatibility or donor medical eligibility. All donor screening, cross-matching, inventory release, and blood transfusions must be performed by qualified healthcare professionals at licensed blood banks.

---

## Live Demo (Free Cloud Deployment: Vercel + Render + Neon)

- **Public Frontend (Vercel):** *(Pending live deploy — add your `https://<app>.vercel.app` URL after Step 3 in [DEPLOYMENT.md](DEPLOYMENT.md))*
- **Public Backend API (Render):** *(Pending live deploy — `https://<service>.onrender.com/api/`)*
- **Backend Health Check (Render):** *(Pending live deploy — `https://<service>.onrender.com/api/health/`)*
- **Deployment Guide:** See [DEPLOYMENT.md](DEPLOYMENT.md) for step-by-step free-tier setup (Neon PostgreSQL + Render Python Web Service + Vercel Vite SPA).

---

## 1. Technology Stack & Architecture

- **Frontend (`lifelink/frontend`)**: React 19 (JavaScript), Vite, Tailwind CSS v4, React Router DOM, Context API (`AuthContext`, `LanguageContext` for `en`/`hi`/`kn`/`ta`/`te`), Axios (JWT request & refresh interceptors), `qrcode.react` (QR check-in passes), Lucide React icons, Recharts (analytics), Leaflet + OpenStreetMap (India-wide discovery), Vitest + React Testing Library.
- **Backend (`lifelink/backend`)**: Python, Django 6, Django REST Framework, SimpleJWT (refresh rotation & blacklisting), Django Channels + Daphne (WebSocket notifications & real-time chat + API polling fallback), PostgreSQL (`psycopg2-binary` + `dj-database-url`), `django-cors-headers`, `python-dotenv`.
- **Django Apps**:
  - `accounts`: Custom `User` (`DONOR`, `REQUESTER`, `BLOOD_BANK`, `ADMIN`), `RequesterProfile`, `PasswordResetToken`, RBAC permissions, public metrics endpoint.
  - `donors`: `DonorProfile` (explicit opt-in consent & availability), `DonationRecord`, privacy-aware donor directory, voluntary donor milestones & interval reminders.
  - `blood_banks`: `BloodBank` (organization profile, working hours, services, appointment slots), `BloodBankVerification` (license document upload & review), `BloodInventoryItem` (component batch tracking with automatic `NEAR_EXPIRY`/`EXPIRED` detection), `BloodDonationCamp` & `CampRegistration` (QR-enabled camp registration), Blood Bank Dashboard & Donor Management APIs.
  - `requests_app`: `BloodRequest`, `DonorResponse`, dedicated `services.py` matching module, duplicate detection & automated request expiry with requester notifications.
  - `communications`: `DonationInvitation`, `DonationAppointment` (UUID `checkin_token` for QR check-in, `DECLINE` workflow, calendar coordination), `Conversation`, `Message`, WebSocket `ChatConsumer` (`ws/chat/<id>/`), participant-enforced authorization & unread counters.
  - `notifications`: `Notification`, Channels `NotificationConsumer` (`ws/notifications/`), API polling fallback.
  - `administration`: `Report`, `AuditLog`, city-wise analytics & CSV reporting, verification approval, duplicate flagging, user suspension, and `POST /api/admin/run-automation/`.
  - `core`: Automated maintenance (`run_automated_reminders_and_expiry`), `manage.py run_automation`, `manage.py seed_dev_data`, India locations catalog.

---

## 2. Windows Installation & PostgreSQL Setup

### PostgreSQL Setup (Windows)
1. Open **pgAdmin 4** or **SQL Shell (`psql`)** as `postgres`.
2. Create the database and role:
   ```sql
   CREATE DATABASE lifelink_db;
   CREATE USER lifelink_user WITH PASSWORD 'your_strong_password';
   GRANT ALL PRIVILEGES ON DATABASE lifelink_db TO lifelink_user;
   \c lifelink_db
   GRANT ALL ON SCHEMA public TO lifelink_user;
   ```
3. Copy `lifelink/backend/.env.example` to `lifelink/backend/.env` and configure:
   ```env
   DB_ENGINE=postgresql
   DB_NAME=lifelink_db
   DB_USER=lifelink_user
   DB_PASSWORD=your_strong_password
   DB_HOST=localhost
   DB_PORT=5432
   ```
   *(For local evaluation without PostgreSQL credentials, `DB_ENGINE=sqlite` is also supported.)*

### Backend Setup (PowerShell)
```powershell
cd lifelink\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_dev_data   # Clearly labelled development sample data
```

### Frontend Setup (PowerShell)
```powershell
cd lifelink\frontend
npm install
copy .env.example .env
```

---

## 3. Running Locally (Windows PowerShell)

### Start Backend (ASGI with Daphne for HTTP + WebSockets)
```powershell
cd lifelink\backend
.\.venv\Scripts\python.exe -m daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

### Start Frontend
```powershell
cd lifelink\frontend
npm run dev
```
Visit `http://localhost:5173`.

---

## 4. Testing Commands

### Backend Tests
```powershell
cd lifelink\backend
.\.venv\Scripts\python.exe manage.py test tests -v 2
```

### Frontend Tests, Lint & Build
```powershell
cd lifelink\frontend
npm test
npm run lint
npm run build
```

---

## 5. REST API & WebSocket Documentation

### Authentication (`/api/auth/`)
- `POST /api/auth/register/` — Public registration for `REQUESTER`, `DONOR`, or `BLOOD_BANK` (`ADMIN` blocked).
- `POST /api/auth/login/` — Obtain JWT `access` & `refresh` tokens + user context.
- `POST /api/auth/refresh/` — Rotate refresh token & obtain new access token.
- `POST /api/auth/logout/` — Blacklist refresh token.
- `GET, PATCH /api/auth/me/` — Read/update current user profile.
- `POST /api/auth/password-reset/` & `POST /api/auth/password-reset/confirm/` — Single-use reset flow.
- `GET /api/auth/public-meta/` — Real database metrics, featured blood banks, locations, blood groups.

### Karnataka Location Catalog & Public Meta (`/api/districts/`, `/api/locations/`)
- `GET /api/districts/` — Official list of all 31 Karnataka districts with centre coordinates, city lists, and valid radius presets (`5`, `10`, `25`, `50`, `100` km).
- `GET /api/locations/search/?district=...&city=...&q=...` — Search Karnataka districts, cities/towns, and localities.

### Donors (`/api/donors/`)
- `GET /api/donors/` — Privacy-aware Karnataka donor directory searchable by `district`, `city`, `locality`, `blood_group`, optional coordinates & `radius`, `sort=nearest|farthest` (hides phone, email, exact home address/coordinates).
- `GET /api/donors/nearby/?latitude=...&longitude=...&radius=10&blood_group=...` — Dedicated paginated Haversine nearest-donor discovery API (`location_discovery_enabled=True` & consent enforced, rounds public coords, returns `distance_km` and expand-radius prompt).
- `GET, PATCH /api/donors/me/` — Donor self-profile, locality, location discovery toggle & consent management.
- `PATCH /api/donors/availability/` — Toggle availability, notifications, location discovery, and consent.
- `GET, POST /api/donors/donations/` — Donor donation history & self-logged records.
- `GET /api/donors/me/milestones/` — Voluntary donation milestone badges, 90-day voluntary interval tracker, and upcoming appointment reminders.

### Blood Banks, Inventory & Camps (`/api/blood-banks/`)
- `GET /api/blood-banks/` & `GET /api/blood-banks/{id}/` — Verified Karnataka blood bank directory searchable by `district`, `city`, `locality`, `q`, optional `radius`, `sort=nearest|farthest`.
- `GET /api/blood-banks/nearby/?latitude=...&longitude=...&radius=25` — Dedicated paginated nearest-verified-blood-bank Haversine search (`VERIFIED` only, returns `distance_km`).
- `POST /api/blood-banks/register/` — Submit blood bank for admin verification.
- `GET, PATCH /api/blood-banks/me/` — Blood Bank organization profile & camp announcements.
- `GET /api/blood-banks/me/dashboard/` — Blood Bank metrics (opted-in donors, inventory alerts, upcoming camps, invitations, appointments, donations, unread messages).
- `GET, POST /api/blood-banks/me/verification/` — Upload license verification documents (`.pdf`, `.png`, `.jpg`, `.jpeg`, max 5 MB).
- `GET /api/blood-banks/me/donors/` — Search opted-in voluntary donors (privacy-protected).
- `GET, POST /api/blood-banks/me/inventory/` & `PATCH, DELETE /api/blood-banks/me/inventory/{id}/` — Blood component batch tracking (`WHOLE_BLOOD`, `PRBC`, `PLATELETS`, `FFP`, `CRYOPRECIPITATE`) with automated expiry alerts.
- `GET /api/blood-banks/camps/` & `POST /api/blood-banks/camps/{id}/register/`, `POST /api/blood-banks/camps/{id}/cancel/` — Public verified camps listing & donor registration (generates camp QR `checkin_token`).
- `GET, POST /api/blood-banks/me/camps/`, `PATCH /api/blood-banks/me/camps/{id}/`, & `POST /api/blood-banks/me/camps/qr-checkin/` — Blood bank camp management & QR attendee check-in.
- `GET /api/blood-banks/me/requests/` & `POST /api/blood-banks/me/requests/{id}/respond/` — Respond to requests & open requester chat.
- `POST /api/blood-banks/me/donations/` — Record completed donation event after professional screening.

### Communications, Invitations & Appointments (`/api/communications/`)
- `GET, POST /api/communications/invitations/` — List invitations or send invitation (Blood Bank -> opted-in Donor, duplicate-protected).
- `POST /api/communications/invitations/{id}/respond/` — Donor `ACCEPT` / `DECLINE`.
- `GET, POST /api/communications/appointments/` — Donor request slot or Blood Bank propose slot (generates UUID `checkin_token`).
- `PATCH /api/communications/appointments/{id}/` — `CONFIRM`, `DECLINE`, `RESCHEDULE`, `CANCEL`, or `COMPLETE` (Blood Bank staff only for completion).
- `POST /api/communications/appointments/qr-checkin/` — Verify donor appointment QR `checkin_token` at blood bank reception.
- `GET, POST /api/communications/conversations/` — List/search authorized conversations (with `total_unread`) or initiate chat.
- `GET, POST /api/communications/conversations/{id}/messages/` — Message history (with read receipts) & send message.
- `WS /ws/chat/{conversation_id}/?token=<JWT>` — Real-time conversation WebSocket.

### Blood Requests (`/api/requests/`, `/api/donor/`)
- `GET, POST /api/requests/` — Create Karnataka request with geolocation/district+locality & `search_radius_km` (triggers nearest-first donor matching & returns `nearby_donors` + `nearby_blood_banks`).
- `GET, PATCH /api/requests/{id}/` — View details (with consent-gated contacts & blood bank chats) or edit active request.
- `POST /api/requests/{id}/expand-search/` — Expand search radius (`10|25|50|100|all`) without creating a duplicate request.
- `POST /api/requests/{id}/cancel/` & `POST /api/requests/{id}/resolve/` — Cancel or fulfill request & notify matched donors.
- `POST /api/requests/{id}/respond/` & `GET /api/donor/responses/` — Donor `ACCEPT`/`DECLINE` & history.

### Notifications, Automation & Administration (`/api/notifications/`, `/api/admin/`, `/api/reports/`)
- `GET /api/notifications/`, `PATCH /api/notifications/{id}/read/`, `POST /api/notifications/read-all/`, `WS /ws/notifications/?token=<JWT>`
- `POST /api/reports/` — File user/request/communication abuse report.
- `GET /api/admin/dashboard/`, `/users/`, `/users/{id}/suspend/`, `/donors/`, `/donors/{id}/verify/`, `/blood-banks/`, `/blood-banks/verifications/`, `/blood-banks/{id}/verify/`, `/requests/`, `/requests/{id}/flag-duplicate/`, `/reports/`, `/reports/{id}/`, `POST /api/admin/run-automation/` (also runnable via `python manage.py run_automation`).
