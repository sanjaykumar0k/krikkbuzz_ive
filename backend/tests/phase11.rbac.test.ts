import * as http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { WebSocket } from 'ws';
import { Role } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { closeWebSocket, initWebSocket } from '../src/websocket/index.js';

const suffix = Date.now().toString(36);
const fan1Email = `rbac-fan1-${suffix}@example.com`;
const fan2Email = `rbac-fan2-${suffix}@example.com`;
const adminEmail = `rbac-admin-${suffix}@example.com`;

let fan1Token = '';
let fan1Id = '';
let fan2Token = '';
let fan2Id = '';
let adminToken = '';
let adminId = '';
let wsServer: http.Server;
let wsPort = 0;

beforeAll(async () => {
  await prisma.$connect();

  wsServer = http.createServer(app);
  initWebSocket(wsServer);
  await new Promise<void>((resolve) => {
    wsServer.listen(0, '127.0.0.1', () => {
      const addr = wsServer.address();
      wsPort = typeof addr === 'object' && addr ? addr.port : 0;
      resolve();
    });
  });

  // Attempt privilege escalation on public signup (must still get FAN role).
  const s1 = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'RBAC Fan One', email: fan1Email, password: 'password123', role: 'ADMIN' });
  expect(s1.status).toBe(201);
  expect(s1.body.user.role).toBe('FAN');
  fan1Token = s1.body.token;
  fan1Id = s1.body.user.id;

  const s2 = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'RBAC Fan Two', email: fan2Email, password: 'password123' });
  fan2Token = s2.body.token;
  fan2Id = s2.body.user.id;

  const sAdmin = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'RBAC Admin', email: adminEmail, password: 'password123' });
  await prisma.user.update({
    where: { id: sAdmin.body.user.id },
    data: { role: Role.ADMIN },
  });
  const loginAdmin = await request(app)
    .post('/api/auth/login')
    .send({ email: adminEmail, password: 'password123' });
  adminToken = loginAdmin.body.token;
  adminId = loginAdmin.body.user.id;
});

afterAll(async () => {
  await closeWebSocket();
  await new Promise<void>((resolve) => wsServer.close(() => resolve()));
  await prisma.auditLog.deleteMany({ where: { adminId } });
  await prisma.user.deleteMany({ where: { email: { in: [fan1Email, fan2Email, adminEmail] } } });
  await prisma.$disconnect();
});

describe('Enterprise RBAC, AuditLog, Suspension & Ownership Verification', () => {
  it('blocks FAN users from all admin APIs (403) while allowing ADMIN (200)', async () => {
    const adminPaths = [
      '/api/admin/users',
      '/api/admin/audit-logs',
      '/api/admin/system',
      '/api/admin/chat',
      '/api/admin/predictions',
      '/api/admin/polls',
      '/api/admin/achievements',
    ];

    for (const p of adminPaths) {
      const fanRes = await request(app).get(p).set('Authorization', `Bearer ${fan1Token}`);
      expect(fanRes.status).toBe(403);

      const adminRes = await request(app).get(p).set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
    }
  });

  it('prevents FAN self-promotion and cross-user profile edits', async () => {
    const selfPromoteProfile = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ name: 'RBAC Fan One', role: 'ADMIN' });
    expect(selfPromoteProfile.status).toBe(200);
    expect(selfPromoteProfile.body.user.role).toBe('FAN');

    const selfPromoteAdminApi = await request(app)
      .patch(`/api/admin/users/${fan1Id}/role`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ role: 'ADMIN' });
    expect(selfPromoteAdminApi.status).toBe(403);

    const editOther = await request(app)
      .patch(`/api/users/${fan2Id}`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ name: 'Hacked Name' });
    expect(editOther.status).toBe(403);

    // Viewing public profile succeeds and never exposes private email/passwordHash.
    const pub = await request(app).get(`/api/users/${fan2Id}/public`);
    expect(pub.status).toBe(200);
    expect(pub.body.user.email).toBeUndefined();
    expect(pub.body.user.passwordHash).toBeUndefined();
    expect(pub.body.user.phone).toBeUndefined();
  });

  it('allows FAN password change with bcrypt verification', async () => {
    const bad = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword123' });
    expect(bad.status).toBe(400);

    const ok = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ currentPassword: 'password123', newPassword: 'newpassword123' });
    expect(ok.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/auth/login')
      .send({ email: fan1Email, password: 'newpassword123' });
    expect(loginNew.status).toBe(200);
  });

  it('enforces self-protection safeguards, required XP reason, and creates audit logs', async () => {
    const selfDemote = await request(app)
      .patch(`/api/admin/users/${adminId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'FAN' });
    expect(selfDemote.status).toBe(400);

    const selfSuspend = await request(app)
      .patch(`/api/admin/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: true });
    expect(selfSuspend.status).toBe(400);

    const noReasonXp = await request(app)
      .post(`/api/admin/users/${fan2Id}/adjust-xp`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ delta: 50, reason: '' });
    expect(noReasonXp.status).toBe(400);

    const xpOk = await request(app)
      .post(`/api/admin/users/${fan2Id}/adjust-xp`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ delta: 50, reason: 'Community trivia bonus' });
    expect(xpOk.status).toBe(200);
    expect(xpOk.body.user.xpPoints).toBeGreaterThanOrEqual(50);

    const logsRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.logs.some((l: { action: string }) => l.action === 'MANUAL_XP_ADJUSTMENT')).toBe(true);
  });

  it('blocks suspended users from protected APIs, login, and WebSockets', async () => {
    const suspend = await request(app)
      .patch(`/api/admin/users/${fan2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: true, reason: 'Abuse test' });
    expect(suspend.status).toBe(200);

    const meSuspended = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fan2Token}`);
    expect(meSuspended.status).toBe(403);
    expect(meSuspended.body.code).toBe('ACCOUNT_SUSPENDED');

    const loginSuspended = await request(app)
      .post('/api/auth/login')
      .send({ email: fan2Email, password: 'password123' });
    expect(loginSuspended.status).toBe(403);

    // WebSocket must reject suspended user token.
    const wsError = await new Promise<{ code?: string }>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/ws?matchId=demo&since=0&token=${fan2Token}`);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out waiting for ACCOUNT_SUSPENDED ws_error'));
      }, 4000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type?: string; code?: string };
        if (msg.type === 'ws_error') {
          clearTimeout(timer);
          ws.close();
          resolve(msg);
        }
      });
    });
    expect(wsError.code).toBe('ACCOUNT_SUSPENDED');

    // Reactivate fan2 and confirm access restored.
    const reactivate = await request(app)
      .patch(`/api/admin/users/${fan2Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: false });
    expect(reactivate.status).toBe(200);

    const meOk = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fan2Token}`);
    expect(meOk.status).toBe(200);
  });

  it('rejects unauthorized WebSocket admin_action events from FAN accounts', async () => {
    const errMsg = await new Promise<{ code?: string }>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/ws?matchId=demo&since=0&token=${fan1Token}`);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out waiting for FORBIDDEN ws_error'));
      }, 4000);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'admin_action', action: 'reset' }));
      });
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type?: string; code?: string };
        if (msg.type === 'ws_error' && msg.code === 'FORBIDDEN') {
          clearTimeout(timer);
          ws.close();
          resolve(msg);
        }
      });
    });
    expect(errMsg.code).toBe('FORBIDDEN');
  });
});

