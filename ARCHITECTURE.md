# Krikbuzz Live — Architecture & Engineering Design

This document describes the system architecture, data model, real-time streaming protocol, AI grounding design, and key engineering trade-offs for **Krikbuzz Live**.

---

## 1. System Diagram

```mermaid
flowchart TB
  subgraph Clients["Clients (Mobile-First Web / PWA)"]
    Web["React + Vite + TypeScript\n(Vercel)"]
    SW["Service Worker\n(Offline Scorecard Cache)"]
    WSClient["Socket.IO & Native /ws Clients"]
  end

  subgraph Backend["Backend Service (Node.js + Express + TS on Render)"]
    API["REST API Layer\n(routes → controllers → services)"]
    Auth["JWT + RBAC Middleware\n(FAN / ADMIN + Suspension Check)"]
    RL["Chat Rate Limiter\n(5 msgs / 10s per user)"]
    WSS["Dual WebSocket Hub\nSocket.IO /ws + Native ws /ws"]
    Sim["Continuous Ball Simulator\n(demo match, every 3s, atomic TX)"]
    AI["AI Service Layer\n(Commentary, Moderation, Ask Match, Innings Summary)"]
    Platform["Live Platform Config\n(Page Toggles, Maintenance, Banner)"]
  end

  subgraph Data["Persistence & Optional Scaling"]
    PG[("PostgreSQL (Supabase)\nPrisma ORM")]
    Redis[("Redis Pub/Sub\n(Optional G1 multi-instance bus)")]
    Gemini["Google Gemini API\n(with safe deterministic fallbacks)"]
  end

  Web --> SW
  Web --> API
  WSClient <--> WSS
  API --> Auth --> PG
  API --> RL --> AI
  Sim --> PG
  Sim --> WSS
  Sim -.detached async.-> AI
  AI --> Gemini
  AI --> PG
  Platform --> PG
  Platform --> WSS
  WSS <--> Redis
```

---

## 2. Zero-Gap Replay-to-Live WebSocket Handoff

Every client connects to `/ws?matchId=<id>&since=<lastSeq>` (supported over **both** Socket.IO and native WebSocket `ws`).

```mermaid
sequenceDiagram
  participant C as Client (lastSeq = 10)
  participant H as WS Hub (clientsByMatch)
  participant DB as PostgreSQL

  C->>H: Connect /ws?matchId=demo&since=10
  H->>H: Register client in phase = 'replaying' (BEFORE DB query)
  par Live ball arrives mid-query
    H-->>H: Ball seq=13 arrives → appended to client.buffer
  and Replay DB read
    H->>DB: SELECT * FROM Ball WHERE matchId='demo' AND seq > 10 ORDER BY seq ASC
    DB-->>H: Returns seq=11, 12
  end
  H->>C: Emit seq=11, 12 (updates lastSentSeq = 12)
  H->>H: Sort & dedupe buffer (keep seq > lastSentSeq)
  H->>C: Drain seq=13 (lastSentSeq = 13)
  H->>H: Flip phase = 'live'
  H->>C: Emit sync_complete { lastSeq: 13 }
```

**Guarantees:**
- **Zero missed deliveries:** Buffering starts *before* the DB read.
- **Zero duplicates:** Every emit checks `payload.seq > state.lastSentSeq`.
- **Strict sequence ordering:** DB query is ordered `ASC`, buffer is sorted by `seq`.
- **Non-blocking AI:** The ball is stored and broadcast *immediately*; Gemini commentary runs in a detached background promise and later pushes `commentary_update`.

---

## 3. Data Model (PostgreSQL + Prisma)

Source of truth: [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma).

| Model | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `User` | Accounts, roles (`FAN` / `ADMIN`), profile fields, XP, suspension state | `@unique email`, indexes on `email`, `xpPoints`, `isSuspended` |
| `Match` | Match metadata, live scoreboard, teams, striker/non-striker/bowler, `lastSeq` | PK `id` (`"demo"` always present), index on `status` |
| `Ball` | Immutable ball-by-ball delivery log with legal/extra/wicket fields & commentary | `@@unique([matchId, seq])`, indexes on `(matchId, seq)`, `(matchId, innings, over)` |
| `InningsSummary` | Persisted AI summary & 3 highlights when an innings concludes (G2) | `@@unique([matchId, innings])` |
| `Prediction` | User over-run bucket predictions (`0-5`, `6-10`, `11+`), points & scored flag | `@@unique([userId, matchId, innings, over])` prevents double predictions at DB level |
| `ChatMessage` | Approved match chat messages (rejected `422` messages are never saved) | Indexes on `matchId`, `createdAt` |
| `FanReaction` | Persisted stadium emoji reactions per match | Indexes on `(matchId, createdAt)` |
| `FanPoll` / `FanPollVote` | Admin-managed live fan polls & votes | Unique vote per user per poll |
| `MatchPredictionAnalytics` | Snapshot history of Win Probability & projected score | Indexed by `(matchId, innings, over)` |
| `ShotLocation` | Simulated shot coordinates per ball (explicitly flagged `isSimulated: true`) | `@unique ballId`, indexes on `(matchId, batsman)`, `(matchId, region)` |
| `Achievement` / `UserAchievement` | Gamification badge definitions & user awards | Prevents duplicate badge awards |
| `AuditLog` | Immutable trail of every admin action (roles, bans, resets, adjustments, configs) | Indexes on `(adminId, createdAt)`, `(targetType, targetId)`, `createdAt` |
| `SiteSetting` | Admin-controlled page visibility, maintenance mode, banner & featured match | Singleton row `id = "default"` |

---

## 4. Key Design & Engineering Trade-offs

| Decision | Chosen Approach | Trade-off / Alternative |
| --- | --- | --- |
| **Dual WebSocket Hub** | Expose `/ws` on both **Socket.IO** and **native `ws`** | Slightly more hub code, but satisfies both browser Socket.IO clients and raw `ws` evaluation test harnesses seamlessly. |
| **Simulator Placement** | Background timer inside the **persistent Express service** (Render) | Cannot run on serverless frontends (Vercel). Trade-off: Render free tier sleeps after inactivity (~50s cold start). |
| **Async AI Commentary** | Fire-and-forget after DB commit + WebSocket emit | Keeps live fan-out under ~10ms (local 50-client test). Commentary briefly uses a deterministic line before updating if Gemini is slower. |
| **AI Grounding ("Ask the Match")** | Compute stats from PostgreSQL first; inject strict verified JSON into Gemini | Cannot answer trivia outside match data (intentionally refused), guaranteeing **zero fabricated live statistics**. |
| **Deterministic AI Fallbacks** | Safe local generators when `GEMINI_API_KEY` is unset or times out | Less expressive prose when offline, but 100% uptime and never breaks live feeds, moderation, or Q&A. |
| **Scoring Integrity** | Per-match async mutex + atomic Prisma transaction updating `Ball` and `Match` | Serializes writes per match (negligible for 1 ball/3s), preventing race conditions or skipped `seq` numbers. |
| **Rate Limiting** | In-memory sliding window (`5 msg / 10s` per user) | Zero external dependency for single-node deploys; must move to Redis for multi-instance horizontal scaling. |
| **Shot Map Coordinates** | Explicitly labeled `isSimulated: true` deterministic mapping | Demo simulator has no Hawkeye/tracking feed, so honesty/labeling avoids presenting fake tracking data as real. |
| **RBAC & Admin Page Control** | Server-side middleware + `AuditLog` + `SiteSetting` live broadcast | Slightly more schema/events, but guarantees fans cannot access admin actions even via direct API/WS calls, and admin changes update clients live without refreshes. |

---

## 5. What Breaks First at 100,000 Concurrent Fans (and Scaling Path)

1. **Single-node WebSocket fan-out (sockets, CPU JSON serialization, memory):**
   - *Fix:* Run multiple stateless WS pods behind a load balancer using the existing **`redisPubSub.ts` (G1)** channel (`krikbuzz:match:<id>`).
2. **Reconnect "thundering herd" on PostgreSQL (`GET /balls?since=...`):**
   - *Fix:* Cache recent ball slices / match snapshot in **Redis/CDN**, add PgBouncer connection pooling, and route read-heavy queries to PostgreSQL read replicas.
3. **In-memory chat rate limiter resets & drifts across instances:**
   - *Fix:* Replace `chatTimestampsByUser` Map with a Redis sorted-set/sliding-window counter.
4. **LLM cost/latency under bursty Q&A & chat moderation:**
   - *Fix:* Pre-filter obvious abuse locally, cache common match Q&A answers per `lastSeq`, and enforce strict per-user rate limits on `/ask`.

