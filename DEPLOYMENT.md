# Krikbuzz Live 2.0 — Live Cloud Deployment Checklist

Your frontend is deployed at:
**https://krikkbuzz-ive.vercel.app**

## 1. Create PostgreSQL Database (Neon or Supabase)
1. Create a free project on https://neon.tech or https://supabase.com
2. Copy the PostgreSQL connection string (`DATABASE_URL`).

## 2. Deploy Backend (`backend/`) on Render (or Railway)
- `render.yaml` is pre-configured with `CORS_ORIGIN=https://krikkbuzz-ive.vercel.app`.
- `backend/Dockerfile` and `backend/railway.json` are fixed and ready (include `tsconfig.build.json` and `src/` for seeding).
- Required Render/Railway Environment Variables:
  - `NODE_ENV=production`
  - `PORT=4000`
  - `DATABASE_URL=<Neon/Supabase PostgreSQL URL>`
  - `JWT_SECRET=<32+ char random string>`
  - `JWT_EXPIRES_IN=7d`
  - `CORS_ORIGIN=https://krikkbuzz-ive.vercel.app`
  - `SIMULATOR_AUTO_START=true`
  - `SIMULATOR_INTERVAL_MS=3000`
  - `ADMIN_EMAIL=admin@krikbuzz.live`
  - `ADMIN_PASSWORD=<strong admin password>`
  - Optional: `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.0-flash`, `REDIS_URL`
- Confirm `https://<your-backend-url>/api/health` returns `{"status":"ok"}`.

## 3. Connect Vercel Frontend (`frontend/`)
In **Vercel → Project Settings → Environment Variables** (Production):
- `VITE_API_URL=https://<your-backend-url>` (no trailing slash)
- `VITE_WS_URL=https://<your-backend-url>` (no trailing slash)

Then click **Deployments → ⋯ → Redeploy**.

