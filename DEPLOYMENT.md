# Deploying LifeLink (Free Tier: Neon + Render + Vercel)

This guide deploys **LifeLink Karnataka** using 100% free tiers:
- **Database:** [Neon](https://neon.tech) Serverless PostgreSQL (Free)
- **Backend API & WebSockets:** [Render](https://render.com) Free Python Web Service (`daphne` ASGI + WhiteNoise)
- **Frontend SPA:** [Vercel](https://vercel.com) Free Hobby Static Hosting (React + Vite)

> **Important Security Notice:** Never commit real `.env` files, passwords, `SECRET_KEY`, or Neon `DATABASE_URL` strings into GitHub. Enter all secrets strictly in the Render and Vercel dashboards.

---

## Step 1: Create Free PostgreSQL Database on Neon

1. Sign up / log in at **https://neon.tech** (Free tier — no credit card required).
2. Create a new project (e.g., `lifelink-karnataka`) in PostgreSQL 16/17.
3. Copy the **Connection string** (pooled or direct, ensure it ends with `?sslmode=require`):
   ```text
   postgresql://<user>:<password>@<neon-host>.neon.tech/neondb?sslmode=require
   ```
4. Keep this URL private — you will paste it into Render's `DATABASE_URL` environment variable.

---

## Step 2: Deploy Django Backend on Render (Free Web Service)

1. Sign up / log in at **https://render.com** and connect your GitHub account (`kiranan2004-lgtm/BloodDonationSystem`).
2. Click **New + -> Web Service** (or **Blueprint** using `render.yaml` at the repository root).
3. Configure these settings manually if not using Blueprint:
   - **Repository:** `kiranan2004-lgtm/BloodDonationSystem`
   - **Branch:** `main`
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3`
   - **Plan:** `Free`
   - **Build Command:** `./build.sh` *(or `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate --noinput`)*
   - **Start Command:** `daphne -b 0.0.0.0 -p $PORT config.asgi:application`
     *(HTTP-only fallback without WebSockets: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`)*
   - **Health Check Path:** `/api/health/`
4. Add **Environment Variables** in Render:

   | Key | Value |
   |---|---|
   | `SECRET_KEY` | Click **Generate** (or a 50+ char random string) |
   | `DEBUG` | `False` |
   | `DATABASE_URL` | Your Neon `postgresql://...?sslmode=require` string |
   | `ALLOWED_HOSTS` | `<your-service>.onrender.com` *(Render also sets `RENDER_EXTERNAL_HOSTNAME`)* |
   | `CORS_ALLOWED_ORIGINS` | `https://<your-vercel-app>.vercel.app` *(update right after Vercel deploy)* |
   | `CSRF_TRUSTED_ORIGINS` | `https://<your-vercel-app>.vercel.app,https://<your-service>.onrender.com` |
   | `SECURE_SSL_REDIRECT` | `False` *(Render terminates TLS at its edge proxy)* |
   | `RUN_DEMO_SEED` | `true` *(on initial deploy to seed portfolio sample data; can switch to `false` afterward)* |
   | `LIFELINK_DEMO_PASSWORD` | Choose a temporary demo password for seeded demo accounts |

5. Deploy and verify `https://<your-service>.onrender.com/api/health/` returns HTTP `200` JSON with `"database": "postgresql"` and `"database_connected": true`.

---

## Step 3: Deploy React Frontend on Vercel (Free Static Hosting)

1. Sign up / log in at **https://vercel.com** with GitHub.
2. Click **Add New... -> Project** and import `kiranan2004-lgtm/BloodDonationSystem`.
3. Configure **Project Settings**:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend` *(important!)*
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add **Environment Variable** in Vercel:

   | Key | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<your-service>.onrender.com/api` |

   *(Do NOT put any Django `SECRET_KEY`, `DATABASE_URL`, or passwords in Vercel environment variables — Vite env vars are bundled into client-side JavaScript.)*

5. Click **Deploy**. Note your public Vercel URL (`https://<your-vercel-app>.vercel.app`). `frontend/vercel.json` handles SPA rewrites so refreshing nested routes works.

---

## Step 4: Connect Vercel <-> Render CORS & CSRF

1. Go back to **Render -> Environment** for `lifelink-karnataka-api`.
2. Update `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` with your exact `https://<your-vercel-app>.vercel.app` domain (no trailing slash).
3. Save changes (Render triggers an automatic redeploy).

---

## Step 5: Portfolio Demo Accounts & Seed Verification

When `RUN_DEMO_SEED=true` and `LIFELINK_DEMO_PASSWORD` are set on Render (or run once locally via `DATABASE_URL="<neon-url>" python manage.py seed_demo_data`), the following **sample demo accounts** are created for Karnataka:

| Role | Demo Email | Purpose |
|---|---|---|
| **Donor** | `demo.donor@lifelink-demo.example` | View matching requests, invitations, QR appointments, donation history |
| **Requester** | `demo.requester@lifelink-demo.example` | Post blood requests, nearest Karnataka donor & blood bank search |
| **Blood Bank** | `demo.bloodbank@lifelink-demo.example` | Search opted-in donors, send invitations, manage appointments, sample inventory & camps |

- Password: Value configured via `LIFELINK_DEMO_PASSWORD` (never hardcoded in GitHub).
- **Admin Demo Access:** Only created if you explicitly set `LIFELINK_DEMO_ADMIN_PASSWORD` (`demo.admin@lifelink-demo.example`) or run `createsuperuser`. Keep admin credentials private when sharing public links.
- Recruiters can also register brand-new **Donor**, **Requester**, or **Blood Bank** accounts directly at `/register`.

---

## Known Free-Tier Limitations

- **Render Free Cold Starts:** Render spins down free web services after 15 minutes of inactivity. The first request after sleep takes ~30–60 seconds to wake up.
- **Channel Layer (`InMemoryChannelLayer`):** Real-time WebSockets work with single-process Daphne (`-p $PORT`), and automatically fall back to REST API polling (`8s` chat / `15s` notifications) if the connection sleeps or drops.
- **Ephemeral Render Disk (`MEDIA_ROOT`):** Local disk uploads on Render Free reset on redeploy; verification upload metadata remains in Neon PostgreSQL, while durable public file storage in production would require an object store (e.g., S3/R2).
