# Krikbuzz Live — Real-Time Cricket Match Centre with AI

**Every Ball. Every Moment. Live.**

Krikbuzz Live is an end-to-end full-stack cricket match centre featuring a real React frontend, Express + TypeScript backend, PostgreSQL database with Prisma ORM, Socket.IO real-time streaming with zero-gap reconnect replay, a continuous background match simulator, over predictions, live leaderboard, moderated fan chat, and Google Gemini AI integration.

## Live Deployment

- **Frontend (Vercel):** https://krikkbuzz-ive.vercel.app
- **Backend API & WebSocket (Render):** https://krikkbuzz-live-huib.onrender.com
- **Health Check:** https://krikkbuzz-live-huib.onrender.com/api/health
- **OpenAPI Docs:** https://krikkbuzz-live-huib.onrender.com/api/docs
- **Database:** Supabase PostgreSQL (Session Pooler)

> **Note:** On Render's free tier, the backend spins down after inactivity and may take ~50 seconds to wake up on the first request. Open `/api/health` once before testing or presenting.

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Client["Frontend (React + Vite + TS)"]
    UI["Pages & Match Centre UI"]
    TQ["TanStack Query (REST)"]
    WSClient["Socket.IO /ws Client"]
  end

  subgraph Server["Backend (Node + Express + TS)"]
    API["REST API + JWT/RBAC"]
    WSS["Socket.IO /ws (Replay-to-Live Handoff)"]
    SIM["Continuous Match Simulator (3s tick)"]
    AI["Gemini AI Service (Async Commentary, Moderation, Grounded Ask)"]
  end

  subgraph DB["PostgreSQL + Prisma"]
    PG["Users, Matches, Balls, Predictions, ChatMessages"]
  end

  UI --> TQ --> API
  UI --> WSClient <--> WSS
  API --> PG
  SIM --> PG
  SIM --> WSS
  SIM -.detached.-> AI
  API --> AI
  AI --> PG
```

### Safe Replay-to-Live WebSocket Handoff
To guarantee **zero missed deliveries**, **zero duplicates**, and **strict ascending sequence ordering** across disconnects/reconnects:
1. On socket connection to `/ws?matchId=demo&since=<lastSeq>`, the server **registers the client in `clientsByMatch` in `'replaying'` mode BEFORE querying PostgreSQL**.
2. Any live ball broadcast while the DB query runs is appended to the client's in-memory `buffer`.
3. The server queries PostgreSQL for all balls with `seq > since` ordered `ASC` and emits them.
4. The server sorts, deduplicates (`seq > lastSentSeq`), and drains the `buffer`.
5. The server flips the client atomically to `'live'` mode and emits `sync_complete`.
6. Overlapping `resync` calls are guarded by a monotonic `syncGeneration` counter.

---

## Folder Structure

```
d:\accio project\
├── .env.example
├── .gitignore
├── docker-compose.yml
├── render.yaml                       # Render backend blueprint
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── railway.json                  # Railway deploy config
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── prisma.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── migrations/
│   │       └── 20261222085618_init/migration.sql
│   ├── scripts/
│   │   ├── start-db.ts               # Persistent embedded PostgreSQL launcher
│   │   └── verify-phase1.ts          # DB + migrate + seed + full Vitest runner
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   ├── prisma.ts
│   │   │   └── embeddedDb.ts         # Auto-starts local PG in dev only
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts
│   │   │   ├── error.middleware.ts
│   │   │   ├── rateLimit.middleware.ts
│   │   │   └── validate.middleware.ts
│   │   ├── services/
│   │   ├── simulator/
│   │   │   ├── index.ts
│   │   │   ├── rosters.ts
│   │   │   ├── commentary.ts
│   │   │   ├── scoringEngine.ts
│   │   │   └── matchSimulator.ts
│   │   ├── websocket/
│   │   │   └── index.ts
│   │   ├── ai/
│   │   │   ├── index.ts
│   │   │   ├── geminiClient.ts
│   │   │   ├── commentary.ai.ts
│   │   │   ├── moderation.ai.ts
│   │   │   └── askMatch.ai.ts
│   │   ├── validators/
│   │   └── utils/
│   └── tests/
│       ├── phase1.api.test.ts        # Auth, RBAC, REST API, rate limit, moderation
│       ├── phase2.realtime.test.ts   # Scoring rules, handoff, 50-client load test
│       ├── phase4.ai.test.ts         # Async commentary, grounding, AI moderation
│       └── phase5.audit.test.ts      # Prediction scoring, leaderboard, leak checks
└── frontend/
    ├── vercel.json                   # SPA rewrite rules for Vercel
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── tailwind.config.js
    ├── index.html
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── lib/
        ├── store/
        ├── hooks/
        │   └── useMatchSocket.ts
        ├── components/
        │   ├── brand/Logo.tsx
        │   ├── layout/
        │   ├── match/
        │   └── ui/
        └── pages/
            ├── LandingPage.tsx
            ├── LoginPage.tsx
            ├── SignupPage.tsx
            ├── LiveMatchPage.tsx
            ├── PredictionsPage.tsx
            ├── LeaderboardPage.tsx
            ├── FanZonePage.tsx
            └── AdminDashboardPage.tsx
```

---

## Local Setup

### Prerequisites
- Node.js 20+ (tested on Node v25.5.0)
- No external PostgreSQL install required for local dev — `embedded-postgres` runs persistently in `backend/.pgdata/` and auto-starts in `development` mode. (Or use `docker compose up -d` for Docker PostgreSQL.)

### 1. Backend
```bash
cd backend
npm.cmd install        # (use `npm` on macOS/Linux)
cp .env.example .env   # edit JWT_SECRET & optional GEMINI_API_KEY
npx.cmd prisma generate
npm.cmd run dev        # auto-starts embedded PostgreSQL, demo match & 3s simulator
```
To run migrations + seed manually (with Postgres running):
```bash
cd backend
npx.cmd prisma migrate deploy
npx.cmd tsx prisma/seed.ts
```

### 2. Frontend
```bash
cd frontend
npm.cmd install
cp .env.example .env
npm.cmd run dev
```
Open **http://localhost:5173** in your browser.

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `JWT_SECRET` | Yes | — | Strong secret (≥ 16 chars, 32+ recommended) |
| `JWT_EXPIRES_IN` | No | `7d` | JWT token TTL |
| `PORT` | No | `4000` | HTTP + Socket.IO server port |
| `NODE_ENV` | No | `development` | `development` / `production` / `test` |
| `CORS_ORIGIN` | Yes | `http://localhost:5173` | Comma-separated allowed origins |
| `GEMINI_API_KEY` | No | `""` | Google Gemini API key (safe fallback used if omitted) |
| `GEMINI_MODEL` | No | `gemini-2.0-flash` | Gemini model name |
| `GEMINI_TIMEOUT_MS` | No | `6000` | Gemini request timeout (ms) |
| `SIMULATOR_INTERVAL_MS` | No | `3000` | Milliseconds between simulated deliveries |
| `SIMULATOR_AUTO_START` | No | `true` | Auto-start `demo` match simulator on boot |
| `REDIS_URL` | No | `""` | Optional Redis URL enabling G1 multi-instance WebSocket pub/sub |
| `ADMIN_EMAIL` | Seed | `admin@krikbuzz.live` | Seeded admin login email |
| `ADMIN_PASSWORD` | Seed | `ChangeMeAdmin123!` | Seeded admin login password |

### Frontend (`frontend/.env`)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | Yes | `http://localhost:4000` | Backend REST API base URL |
| `VITE_WS_URL` | Yes | `http://localhost:4000` | Backend Socket.IO base URL |

---

## REST API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Register user (always assigned `FAN` role) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT + user object |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user |
| `GET` | `/api/matches` | Public | List matches with computed overs, CRR, RRR, last 6 balls |
| `GET` | `/api/matches/:id` | Public | Single match details |
| `GET` | `/api/matches/:id/balls?since=0` | Public | Balls with `seq > since` in ascending order |
| `GET` | `/api/matches/:id/summaries` | Public | Persisted G2 AI innings summaries (3 grounded highlights each) |
| `GET` | `/api/matches/:id/predictions` | Bearer JWT | Current user's prediction history & points |
| `POST` | `/api/matches/:id/predictions` | Bearer JWT | Submit `{ innings, over, bucket }`; locks at ball 1; `409` on duplicate/locked |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard (`rank`, `username`, `totalPoints`, `correctPredictions`, `totalPredictions`, `accuracy`) |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer JWT | Send chat message (`429` over 5 msgs/10s, `422` moderation blocked) |
| `POST` | `/api/matches/:id/ask` | Optional JWT | Ask match assistant; grounded strictly in PostgreSQL stats |
| `POST` | `/api/matches/:id/simulate` | **ADMIN JWT** | Control simulator (`start`, `pause`, `resume`, `reset`, `step`) |
| `GET` | `/api/admin/stats` | **ADMIN JWT** | Registered users, active WS connections, predictions, recent chat |

---

## WebSocket Protocol (Dual-Transport: Socket.IO + Native `ws`)

Both transports share the exact same safe replay-to-live handoff and optional **G1 Redis pub/sub** fan-out (`REDIS_URL`).

- **Native WebSocket**: `ws://<BACKEND_HOST>/ws?matchId=demo&since=<lastSeq>`
  - Sends flat JSON frames with `"type"` (`"ball"`, `"sync_complete"`, `"commentary_update"`, `"innings_summary"`, `"leaderboard_update"`, `"chat_message"`, `"match_status"`, `"match_reset"`).
  - Supports client resync message: `{ "type": "resync", "since": lastReceivedSeq }`.
- **Socket.IO**: namespace `/ws` with query parameters:
  `io('<BACKEND_URL>/ws', { query: { matchId: 'demo', since: lastSeq } })`
- **Server → Client Events**:
  - `ball` — `{ type: "ball", seq, matchId, innings, over, ball, batsman, bowler, runs, wickets, extras, extraType, isWicket, wicketType, isLegal, commentary, score, overs, runRate, battingTeam, bowlingTeam, targetScore, status, createdAt, emittedAt }`
  - `sync_complete` — `{ matchId, lastSeq, replayedCount }`
  - `commentary_update` — `{ matchId, seq, commentary, source }`
  - `innings_summary` — `{ matchId, innings, team, score, wickets, overs, runRate, summary, highlights: [string, string, string], source }`
  - `leaderboard_update` — `{ matchId, leaderboard }`
  - `chat_message` — `{ id, matchId, text, createdAt, user }`
  - `match_status` — `{ matchId, status, innings?, battingTeam?, bowlingTeam?, targetScore? }`
  - `match_reset` — `{ matchId, status, lastSeq }`
- **Client → Server Events**:
  - `resync` — `{ since: lastReceivedSeq }` (used on reconnects)

## Good-to-Have & Bonus Features Implemented
- **G1 — Multi-instance WebSocket scaling (Redis pub/sub)**: `backend/src/websocket/redisPubSub.ts` publishes ball/event envelopes to `krikbuzz:match:<id>` when `REDIS_URL` is configured, preventing self-echo loops via `originId`.
- **G2 — AI Innings Summary**: `backend/src/ai/inningsSummary.ai.ts` generates, persists (`InningsSummary` table), broadcasts (`innings_summary`), and serves (`GET /api/matches/:id/summaries`) a summary with 3 grounded highlights when each innings finishes.
- **M7 — Accessibility**: Skip-to-content link, `aria-live="polite"` score/feed/chat/AI regions, `role="tablist"`/`role="tab"`/`role="tabpanel"`, `aria-pressed` toggles, `aria-expanded` mobile nav, and `role="alert"` error banners.
- **Bonus — Wicket Push Notifications**: `frontend/src/hooks/useWicketNotifications.ts` triggers Browser Notification API + toast alerts on live wickets.
- **Bonus — PWA Offline Scorecard**: `frontend/public/manifest.json`, `frontend/public/sw.js`, and `localStorage` scorecard caching keep the latest scorecard viewable offline.
- **Bonus — Voice "Ask the Match"**: Web Speech API microphone input + text-to-speech playback inside `frontend/src/pages/AskKrikbuzzPage.tsx`.

---

## Feature Status

| Requirement | Status | Notes |
| --- | --- | --- |
| **M1** Auth & roles (`FAN`/`ADMIN`) | Complete | JWT Bearer auth, bcrypt, server-enforced RBAC, suspension check, `AuditLog` |
| **M2** Sequenced live feed & scoreboard | Complete | Atomic `seq`, legal-balls-only overs, accurate run rate, 3s looping `demo` match |
| **M3** Realtime (<1s) & zero-gap replay | Complete | Dual Socket.IO + native `/ws`; local 50-client test avg `5.1–7.7ms` (max `11ms`) |
| **M4** Predictions & live leaderboard | Complete | Locked on over start, DB unique constraint, 10/3/0 scoring, live updates |
| **M5** Fan chat, rate limit & AI moderation | Complete | Real-time chat, `5 msg / 10s` (`429`), AI abuse block (`422`), live admin delete |
| **M6** Grounded AI commentary & Ask Match | Complete | Non-blocking per-ball commentary + PostgreSQL-grounded Q&A + refusal guardrails |
| **M7** Mobile-first responsive & a11y UI | Complete | Skeletons, empty/error states, ARIA live regions, skip link, keyboard focus |
| **G1** Redis pub/sub scaling | Complete | `backend/src/websocket/redisPubSub.ts` (activates when `REDIS_URL` is set) |
| **G2** AI innings summary (3 highlights) | Complete | `InningsSummary` table, `innings_summary` WS event, `GET /api/matches/:id/summaries` |
| **Bonus** Wicket push notifications | Complete | Browser Notification API + toast watcher |
| **Bonus** Offline PWA scorecard | Complete | `manifest.json`, `sw.js`, `localStorage` snapshot fallback |
| **Bonus** Voice "Ask the Match" | Complete | Web Speech API mic input + read-aloud |
| **Extras** Live Admin Page Controls | Complete | Toggle user pages, maintenance mode, banner & featured match over WS |
| **Extras** Win Probability, Shot Map, Player Battles | Complete | Shot coordinates clearly labeled `isSimulated: true` |

## Test Logins

- **Register any new `FAN` account** directly on `/signup` (public signup always enforces `FAN`).
- **Local development seed (`backend/prisma/seed.ts`):** reads `ADMIN_EMAIL` (default `admin@krikbuzz.live`) and `ADMIN_PASSWORD` (default `ChangeMeAdmin123!`).
- **Live production Admin credentials:** configured via Render environment variables (never committed to git) and shared privately in the submission notes.

## AI Usage Log

- **Runtime AI (Product Features):**
  - **Google Gemini API** (`GEMINI_MODEL`, default `gemini-2.0-flash`) for:
    1. Detached asynchronous 1-line commentary per ball (`commentary.ai.ts`) with safe deterministic fallback.
    2. Chat moderation (`moderation.ai.ts`) combining fast local pre-checks + Gemini JSON classification, returning HTTP `422` on abuse.
    3. Grounded Q&A (`askMatch.ai.ts`) injected strictly with backend-computed PostgreSQL statistics and refusal instructions for unanswerable questions.
    4. Innings summary with 3 highlights (`inningsSummary.ai.ts`).
- **Development Assistance:**
  - Used an AI coding assistant during architecture scaffolding, iterative UI/UX refinement, deployment debugging (Render lockfile & CORS config), automated test writing, and documentation (`README.md`, `ARCHITECTURE.md`). All generated code, API contracts, database migrations, builds, and live endpoints were verified directly before submission.

---

## Architecture Documentation

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system diagram, replay-to-live sequence diagram, complete Prisma data model summary, engineering trade-offs, and 100k-fan scaling plan.

---

## Testing

Run the full automated suite (starts embedded PostgreSQL, applies migrations, seeds data, runs all Vitest + Supertest + Socket.IO tests including the 50-client load test):

```bash
cd backend
npx.cmd tsx scripts/verify-phase1.ts
```

Note: Frontend Playwright E2E browser tests are **not** included yet in this repository. All backend REST API, RBAC, scoring engine, replay handoff, 50-client WebSocket load, AI grounding/moderation/commentary, prediction scoring, and security leak tests are automated via Vitest + Supertest + Socket.IO client.

---

## Deployment Guide

> **Important**: Never run the persistent background simulator on a serverless frontend platform. Deploy the **frontend** to Vercel and the **backend** to a persistent Node service (Render or Railway) backed by Neon or Supabase PostgreSQL.

### 1. Database (Neon or Supabase PostgreSQL)
1. Create a PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com).
2. Copy the connection string into `DATABASE_URL`.

### 2. Backend (Render or Railway)
- **Render**: Use the included `render.yaml` Blueprint (Root directory: `backend`, Build: `rm -f package-lock.json && npm install --include=dev && npx prisma generate && npm run build`, Start: `npx prisma migrate deploy && npx tsx prisma/seed.ts && node dist/server.js`, Health check: `/api/health`).
- **Railway**: Point to `backend/` (uses `backend/railway.json` or `backend/Dockerfile`).
- Set production env vars (`NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`, `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SIMULATOR_AUTO_START=true`).

### 3. Frontend (Vercel)
- Import the repo with Root Directory set to `frontend`.
- `frontend/vercel.json` handles SPA client-side routing rewrites automatically.
- Set env vars:
  - `VITE_API_URL=https://<your-backend>.onrender.com`
  - `VITE_WS_URL=https://<your-backend>.onrender.com`

### Production Deployment Checklist
- [ ] PostgreSQL database created (Neon / Supabase) and `DATABASE_URL` configured
- [ ] Strong random `JWT_SECRET` set (never commit `.env`)
- [ ] Strong `ADMIN_EMAIL` / `ADMIN_PASSWORD` set before running initial seed
- [ ] `CORS_ORIGIN` set to exact deployed Vercel origin(s)
- [ ] `GEMINI_API_KEY` set (or intentionally omitted to use safe fallbacks)
- [ ] `SIMULATOR_AUTO_START=true` verified on persistent backend service
- [ ] `GET /api/health` returns `200 {"status":"ok"}`
- [ ] `wss://<backend>/ws?matchId=demo&since=0` streams live deliveries under 1 second
- [ ] Signup assigns `FAN` role and admin routes return `403` for `FAN`
- [ ] Deployed frontend routes (`/live`, `/predictions`, `/leaderboard`, `/fan-zone`, `/admin`) refresh cleanly without 404

---

## 20-Minute Technical Walkthrough Outline

1. **Product Demo (4 min)**: Landing page live preview → `/live` scoreboard updating every 3s → Predictions & Leaderboard → Fan Chat (show `422` moderation + `429` rate limit) → Ask the Match AI (grounded answer + unsupported refusal) → Admin Simulator Controls.
2. **Backend Architecture & Database (4 min)**: Walk through `backend/prisma/schema.prisma` (unique constraints on `(matchId, seq)` and `(userId, matchId, innings, over)`), layered `routes → controllers → services`, JWT middleware, and backend `ADMIN` RBAC.
3. **Scoring Engine & Continuous Simulator (4 min)**: Walk through `scoringEngine.ts` (legal vs illegal balls, strike rotation, innings transition, per-match async mutex, atomic Prisma transaction).
4. **WebSocket Replay-to-Live Handoff (4 min)**: Walk through `websocket/index.ts` (subscribe-before-query, buffering, dedupe drain, `syncGeneration` guard) and show the 50-client load test result.
5. **AI Integration & Grounding (4 min)**: Walk through `commentary.ai.ts` (detached non-blocking updates), `moderation.ai.ts` (pre-check + Gemini JSON + `422`), and `askMatch.ai.ts` (DB-verified JSON stats + strict refusal rules + fallbacks).

