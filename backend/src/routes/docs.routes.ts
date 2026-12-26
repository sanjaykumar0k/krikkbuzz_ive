import { Router } from 'express';

const router = Router();

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Krikbuzz Live 2.0 API',
    version: '2.0.0',
    description:
      'Real-time cricket match centre API with dual WebSocket streaming, AI commentary/moderation/Q&A, statistical win probability, predictions, polls, gamification, and server-side RBAC + Audit Logs.',
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/api/health': { get: { summary: 'Health check', responses: { '200': { description: '{ status: "ok" }' } } } },
    '/api/auth/signup': { post: { summary: 'Register FAN account (ignores supplied role)', responses: { '201': { description: 'JWT + user' } } } },
    '/api/auth/login': { post: { summary: 'Login (blocks suspended accounts with 403)', responses: { '200': { description: 'JWT + user' } } } },
    '/api/auth/me': { get: { summary: 'Current authenticated user', security: [{ bearerAuth: [] }] }, patch: { summary: 'Update own profile', security: [{ bearerAuth: [] }] } },
    '/api/auth/change-password': { post: { summary: 'Change own password (bcrypt verified)', security: [{ bearerAuth: [] }] } },
    '/api/auth/achievements': { get: { summary: 'User XP, fan level, badges, participation history', security: [{ bearerAuth: [] }] } },
    '/api/users/{id}/public': { get: { summary: 'Public user profile (no email/phone/passwordHash)' } },
    '/api/users/{id}': { patch: { summary: 'Edit own user profile (403 for other users)', security: [{ bearerAuth: [] }] } },
    '/api/matches': { get: { summary: 'List matches' }, post: { summary: 'Create new live match (ADMIN only)', security: [{ bearerAuth: [] }] } },
    '/api/matches/{id}': { get: { summary: 'Match detail' }, patch: { summary: 'Update match metadata (ADMIN)', security: [{ bearerAuth: [] }] }, delete: { summary: 'Delete non-demo match (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/matches/{id}/balls': { get: { summary: 'Fetch balls with seq > since' } },
    '/api/matches/{id}/highlights': { get: { summary: 'Automated match highlights & latest over recap' } },
    '/api/matches/{id}/bowling-spells': { get: { summary: 'Bowler economy heat grid & over-by-over spells' } },
    '/api/matches/{id}/win-probability': { get: { summary: 'Statistical AI win probability & timeline (estimated)' } },
    '/api/matches/{id}/prediction-analytics': { get: { summary: 'Expected score, next-over forecast & momentum' } },
    '/api/matches/{id}/shot-map': { get: { summary: '10-region simulated shot map with filters' } },
    '/api/matches/{id}/player-battle': { get: { summary: 'Verified player comparison & head-to-head' } },
    '/api/matches/{id}/predictions': { get: { summary: 'My predictions', security: [{ bearerAuth: [] }] }, post: { summary: 'Submit over prediction', security: [{ bearerAuth: [] }] } },
    '/api/matches/{id}/leaderboard': { get: { summary: 'Live match prediction leaderboard' } },
    '/api/matches/{id}/polls': { get: { summary: 'Live PostgreSQL-backed fan polls' } },
    '/api/matches/{id}/polls/vote': { post: { summary: 'Vote in poll (auth, 409 on duplicate)', security: [{ bearerAuth: [] }] } },
    '/api/matches/{id}/chat': { get: { summary: 'Recent human-only chat messages' }, post: { summary: 'Send chat message (5/10s limit + 422 AI moderation)', security: [{ bearerAuth: [] }] } },
    '/api/matches/{id}/reactions': { post: { summary: 'Persist live emoji reaction & broadcast' } },
    '/api/matches/{id}/ask': { post: { summary: 'Grounded Ask Krikbuzz AI Q&A' } },
    '/api/matches/{id}/simulate': { post: { summary: 'Start/pause/resume/reset/step match (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/stats': { get: { summary: 'Extended admin dashboard telemetry (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/users': { get: { summary: 'List all users (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/users/{id}/role': { patch: { summary: 'Promote/demote user with safeguards (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/users/{id}/status': { patch: { summary: 'Suspend/reactivate account (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/users/{id}/adjust-xp': { post: { summary: 'Manual XP adjustment with mandatory reason (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/predictions/{id}/adjust': { patch: { summary: 'Manual prediction adjustment with mandatory reason (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/chat/{id}': { delete: { summary: 'Moderate/remove chat message (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/polls': { get: { summary: 'List polls (ADMIN)' }, post: { summary: 'Create poll (ADMIN)' } },
    '/api/admin/achievements': { get: { summary: 'List badges (ADMIN)' }, post: { summary: 'Create badge (ADMIN)' } },
    '/api/admin/audit-logs': { get: { summary: 'Chronological admin audit trail (ADMIN)', security: [{ bearerAuth: [] }] } },
    '/api/admin/system': { get: { summary: 'Node runtime, memory, WS, Redis & AI health (ADMIN)', security: [{ bearerAuth: [] }] } },
  },
};

router.get('/docs.json', (_req, res) => {
  res.json(openApiSpec);
});

router.get('/docs', (_req, res) => {
  const rows = Object.entries(openApiSpec.paths)
    .flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, info]) =>
          `<tr><td><span class="m m-${method}">${method.toUpperCase()}</span></td><td><code>${path}</code></td><td>${(info as { summary?: string }).summary ?? ''}</td></tr>`
      )
    )
    .join('\n');

  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Krikbuzz Live 2.0 — API Docs</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#0B0A14;color:#F8FAFC;margin:0;padding:32px;}
    .wrap{max-width:1000px;margin:0 auto;}
    h1{color:#FFC947;margin:0 0 6px;font-size:28px;}
    p{color:#B5ABD4;margin:0 0 20px;font-size:14px;}
    a{color:#38BDF8;text-decoration:none;font-weight:600;}
    table{width:100%;border-collapse:collapse;background:#1B1830;border:1px solid rgba(181,171,212,.24);border-radius:14px;overflow:hidden;}
    th,td{text-align:left;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.07);font-size:13px;}
    th{background:#131122;color:#B5ABD4;font-size:11px;text-transform:uppercase;letter-spacing:.08em;}
    code{color:#FFE082;font-family:ui-monospace,monospace;}
    .m{padding:3px 8px;border-radius:999px;font-size:10px;font-weight:800;display:inline-block;}
    .m-get{background:rgba(56,189,248,.2);color:#7DD3FC;}
    .m-post{background:rgba(0,240,122,.2);color:#86FCBE;}
    .m-patch{background:rgba(255,170,0,.22);color:#FFE082;}
    .m-delete{background:rgba(244,63,94,.22);color:#FDA4AF;}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Krikbuzz Live 2.0 — API Reference</h1>
    <p>OpenAPI 3.0.3 JSON spec: <a href="/api/docs.json">/api/docs.json</a> · WebSocket hub: <code>ws://host/ws?matchId=demo&amp;since=0</code></p>
    <table>
      <thead><tr><th>Method</th><th>Endpoint</th><th>Description</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</body>
</html>`);
});

export default router;

