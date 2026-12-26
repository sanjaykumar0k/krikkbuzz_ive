import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ExtraType, MatchStatus } from '@prisma/client';
import { prisma } from '../src/config/prisma.js';
import { app } from '../src/app.js';
import { resetChatRateLimits } from '../src/middleware/rateLimit.middleware.js';

const testSuffix = Date.now().toString(36);
const fanEmail = `fan-${testSuffix}@example.com`;
const fan2Email = `fan2-${testSuffix}@example.com`;
const testMatchId = `test-phase1-${testSuffix}`;
const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';

let fanToken = '';
let fan2Token = '';
let adminToken = '';
let fanUserId = '';

beforeAll(async () => {
  await prisma.$connect();
  const demo = await prisma.match.findUnique({ where: { id: 'demo' } });
  if (!demo) {
    throw new Error('Demo match not found. Run prisma seed before tests.');
  }

  // Use an isolated match for deterministic state assertions regardless of live demo match progress.
  await prisma.match.create({
    data: {
      id: testMatchId,
      name: 'India vs Australia - Phase 1 Test',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
      currentInnings: 1,
      currentScore: 19,
      wickets: 0,
      legalBalls: 12,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Yashasvi Jaiswal',
      nonStriker: 'Rohit Sharma',
      currentBowler: 'Pat Cummins',
      lastSeq: 12,
    },
  });

  const balls = [
    { seq: 1, over: 0, ball: 1, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 0 },
    { seq: 2, over: 0, ball: 2, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 4 },
    { seq: 3, over: 0, ball: 3, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 1 },
    { seq: 4, over: 0, ball: 4, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 0 },
    { seq: 5, over: 0, ball: 5, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 2 },
    { seq: 6, over: 0, ball: 6, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 1 },
    { seq: 7, over: 1, ball: 1, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 4 },
    { seq: 8, over: 1, ball: 2, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 0 },
    { seq: 9, over: 1, ball: 3, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 1 },
    { seq: 10, over: 1, ball: 4, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 6 },
    { seq: 11, over: 1, ball: 5, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 0 },
    { seq: 12, over: 1, ball: 6, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 0 },
  ];

  await prisma.ball.createMany({
    data: balls.map((b) => ({
      ...b,
      matchId: testMatchId,
      innings: 1,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      isLegal: true,
      commentary: 'Test delivery.',
    })),
  });
});

beforeEach(() => {
  resetChatRateLimits();
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: {
      email: { in: [fanEmail, fan2Email] },
    },
  });
  await prisma.match.deleteMany({
    where: { id: testMatchId },
  });
  await prisma.$disconnect();
});

describe('Phase 1 Backend REST API Verification', () => {
  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup registers a FAN and ignores attempted ADMIN role escalation', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Test Cricket Fan',
        email: fanEmail,
        password: 'password123',
        role: 'ADMIN',
      });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe(fanEmail);
    expect(res.body.user.name).toBe('Test Cricket Fan');
    expect(res.body.user.role).toBe('FAN');
    expect(res.body.user.passwordHash).toBeUndefined();

    fanToken = res.body.token;
    fanUserId = res.body.user.id;
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Duplicate Fan',
        email: fanEmail,
        password: 'password123',
      });

    expect(res.status).toBe(409);
  });

  it('POST /api/auth/login rejects invalid credentials with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: fanEmail,
        password: 'wrong-password',
      });

    expect(res.status).toBe(401);
  });

  it('POST /api/auth/login authenticates fan and admin users', async () => {
    const fanRes = await request(app)
      .post('/api/auth/login')
      .send({ email: fanEmail, password: 'password123' });

    expect(fanRes.status).toBe(200);
    expect(fanRes.body.user.role).toBe('FAN');
    fanToken = fanRes.body.token;

    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: adminEmail, password: adminPassword });

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.user.role).toBe('ADMIN');
    adminToken = adminRes.body.token;

    const fan2Res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Second Fan', email: fan2Email, password: 'password123' });
    expect(fan2Res.status).toBe(201);
    fan2Token = fan2Res.body.token;
  });

  it('GET /api/auth/me requires valid JWT', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const bad = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid-token');
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.user.id).toBe(fanUserId);

    const profileRes = await request(app)
      .get(`/api/auth/profile?matchId=${testMatchId}`)
      .set('Authorization', `Bearer ${fanToken}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.user.id).toBe(fanUserId);
    expect(typeof profileRes.body.stats.totalChatMessages).toBe('number');

    const updateRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({
        name: 'Updated Cricket Fan',
        role: 'ADMIN',
        phone: '+91 98765 43210',
        location: 'Mumbai, India',
        favoriteTeam: 'India',
        dateOfBirth: '2000-05-15',
        bio: 'Die-hard T20 cricket fan.',
        avatarUrl: 'https://example.com/avatar.png',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.user.name).toBe('Updated Cricket Fan');
    expect(updateRes.body.user.role).toBe('FAN');
    expect(updateRes.body.user.location).toBe('Mumbai, India');
    expect(updateRes.body.user.favoriteTeam).toBe('India');
    expect(updateRes.body.user.avatarUrl).toBe('https://example.com/avatar.png');
  });

  it('GET /api/matches returns demo match with computed stats', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    const demo = res.body.matches.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toBeDefined();
    expect(demo.overs).toBeTruthy();
    expect(typeof demo.runRate).toBe('number');
  });

  it('GET /api/matches/:id/balls?since=0 returns ordered balls after seq', async () => {
    const resAll = await request(app).get(`/api/matches/${testMatchId}/balls?since=0`);
    expect(resAll.status).toBe(200);
    expect(resAll.body.balls.length).toBe(12);

    const seqs = resAll.body.balls.map((b: { seq: number }) => b.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));

    const resAfter = await request(app).get(`/api/matches/${testMatchId}/balls?since=10`);
    expect(resAfter.status).toBe(200);
    expect(resAfter.body.balls.every((b: { seq: number }) => b.seq > 10)).toBe(true);
  });

  it('POST /api/matches/:id/predictions enforces auth, locking, and uniqueness', async () => {
    const unauth = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .send({ innings: 1, over: 5, bucket: '6-10' });
    expect(unauth.status).toBe(401);

    // Over 0 is already completed -> locked (409)
    const locked = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(locked.status).toBe(409);

    // Future over 5 is allowed
    const created = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 5, bucket: '6-10' });
    expect(created.status).toBe(201);
    expect(created.body.prediction.bucket).toBe('6-10');

    // Duplicate prediction for same user/innings/over is rejected (409)
    const duplicate = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 5, bucket: '11+' });
    expect(duplicate.status).toBe(409);
  });

  it('GET /api/matches/:id/leaderboard returns ranked leaderboard', async () => {
    const res = await request(app).get(`/api/matches/${testMatchId}/leaderboard`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
    expect(res.body.leaderboard.length).toBeGreaterThan(0);
    expect(res.body.leaderboard[0].rank).toBe(1);
    expect(res.body.leaderboard[0].totalPoints).toBeGreaterThanOrEqual(
      res.body.leaderboard[res.body.leaderboard.length - 1].totalPoints
    );
  });

  it('POST /api/matches/:id/chat enforces auth, moderation (422), and 5 msg/10s rate limit (429)', async () => {
    const unauth = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .send({ text: 'Hello!' });
    expect(unauth.status).toBe(401);

    const abusive = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'you are an idiot' });
    expect(abusive.status).toBe(422);

    resetChatRateLimits();

    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post(`/api/matches/${testMatchId}/chat`)
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Go India! Message ${i}` });
      expect(ok.status).toBe(201);
    }

    const limited = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'One too many!' });
    expect(limited.status).toBe(429);

    const otherUserOk = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Great batting!' });
    expect(otherUserOk.status).toBe(201);
  });

  it('POST /api/matches/:id/ask answers from verified DB stats and refuses unsupported questions', async () => {
    const topScorerRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'Who is the top scorer?' });
    expect(topScorerRes.status).toBe(200);
    expect(topScorerRes.body.answer).toContain('Rohit Sharma');

    const unsupportedRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'Who will win the next World Cup in 2031?' });
    expect(unsupportedRes.status).toBe(200);
    expect(unsupportedRes.body.answer.toLowerCase()).toContain('not available');
  });

  it('POST /api/matches/:id/simulate enforces ADMIN RBAC on backend', async () => {
    const unauth = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .send({ action: 'step' });
    expect(unauth.status).toBe(401);

    const asFan = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'step' });
    expect(asFan.status).toBe(403);

    const asAdmin = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'step' });
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.matchId).toBe(testMatchId);
  });

  it('GET /api/admin/stats enforces ADMIN RBAC on backend', async () => {
    const asFan = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(asFan.status).toBe(403);

    const asAdmin = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(asAdmin.status).toBe(200);
    expect(typeof asAdmin.body.totalUsers).toBe('number');
  });
});
