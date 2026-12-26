import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { resetChatRateLimits } from '../src/middleware/rateLimit.middleware.js';

const matchId = `test-v2-${Date.now()}`;
const fanEmail = `v2-fan-${Date.now()}@example.com`;
const adminEmail = `v2-admin-${Date.now()}@example.com`;
let fanToken = '';
let adminToken = '';

beforeAll(async () => {
  await prisma.$connect();
  resetChatRateLimits();

  await prisma.match.create({
    data: {
      id: matchId,
      name: 'Krikbuzz 2.0 Verification Match',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
      currentInnings: 2,
      currentScore: 100,
      wickets: 2,
      legalBalls: 60,
      targetScore: 165,
      firstInningsScore: 164,
      firstInningsWickets: 6,
      firstInningsBalls: 120,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Virat Kohli',
      nonStriker: 'Hardik Pandya',
      currentBowler: 'Pat Cummins',
      lastSeq: 3,
    },
  });

  await prisma.ball.createMany({
    data: [
      {
        matchId,
        seq: 1,
        innings: 2,
        over: 9,
        ball: 4,
        batsman: 'Virat Kohli',
        bowler: 'Pat Cummins',
        runs: 4,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        isLegal: true,
        commentary: 'Glorious drive through the covers for four!',
      },
      {
        matchId,
        seq: 2,
        innings: 2,
        over: 9,
        ball: 5,
        batsman: 'Virat Kohli',
        bowler: 'Pat Cummins',
        runs: 6,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        isLegal: true,
        commentary: 'Massive six over mid-wicket!',
      },
      {
        matchId,
        seq: 3,
        innings: 2,
        over: 9,
        ball: 6,
        batsman: 'Hardik Pandya',
        bowler: 'Mitchell Starc',
        runs: 1,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        isLegal: true,
        commentary: 'Quick single down to long on.',
      },
    ],
  });

  const fanRes = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'V2 Tester Fan', email: fanEmail, password: 'password123' });
  fanToken = fanRes.body.token;

  const adminSignup = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'V2 Tester Admin', email: adminEmail, password: 'password123' });
  await prisma.user.update({
    where: { id: adminSignup.body.user.id },
    data: { role: 'ADMIN' },
  });
  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: adminEmail, password: 'password123' });
  adminToken = adminLogin.body.token;
});

afterAll(async () => {
  await prisma.match.deleteMany({ where: { id: matchId } });
  await prisma.user.deleteMany({ where: { email: { in: [fanEmail, adminEmail] } } });
  await prisma.$disconnect();
});

describe('Krikbuzz Live 2.0 Intelligence, Analytics, Shot Map & Gamification', () => {
  it('computes estimated win probability with timeline and disclaimer', async () => {
    const res = await request(app).get(`/api/matches/${matchId}/win-probability`);
    expect(res.status).toBe(200);
    expect(res.body.teamAProbability + res.body.teamBProbability).toBe(100);
    expect(res.body.isEstimated).toBe(true);
    expect(res.body.history.length).toBeGreaterThanOrEqual(1);
    expect(res.body.explanation).toBeTruthy();
  });

  it('returns statistical match predictor estimates', async () => {
    const res = await request(app).get(`/api/matches/${matchId}/prediction-analytics`);
    expect(res.status).toBe(200);
    expect(res.body.isEstimated).toBe(true);
    expect(res.body.expectedFinalScore.predicted).toBeGreaterThanOrEqual(res.body.expectedFinalScore.currentScore);
    expect(res.body.nextOverPrediction.confidence).toBeGreaterThan(0);
    expect(['High', 'Balanced', 'Low']).toContain(res.body.insights.battingMomentum);
  });

  it('generates simulated shot map markers with region aggregation and filters', async () => {
    const res = await request(app).get(`/api/matches/${matchId}/shot-map?batsman=Virat%20Kohli`);
    expect(res.status).toBe(200);
    expect(res.body.isSimulated).toBe(true);
    expect(res.body.totalShots).toBe(2);
    expect(res.body.totalRuns).toBe(10);
    expect(res.body.regions).toHaveLength(10);
  });

  it('returns verified player battle stats and honest head-to-head status', async () => {
    const battle = await request(app).get(
      `/api/matches/${matchId}/player-battle?playerA=Virat%20Kohli&playerB=Pat%20Cummins`
    );
    expect(battle.status).toBe(200);
    expect(battle.body.playerA.runs).toBe(10);
    expect(battle.body.playerB.runsConceded).toBe(10);
    expect(battle.body.headToHead.available).toBe(true);

    // Pair with no direct deliveries in DB must report unavailable honestly.
    const noH2H = await request(app).get(
      `/api/matches/${matchId}/player-battle?playerA=Virat%20Kohli&playerB=Mitchell%20Starc`
    );
    expect(noH2H.status).toBe(200);
    expect(noH2H.body.headToHead.available).toBe(false);
  });

  it('persists fan reactions, awards XP, and unlocks badges without duplicates', async () => {
    const rx = await request(app)
      .post(`/api/matches/${matchId}/reactions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ emoji: '🚀' });
    expect(rx.status).toBe(201);
    expect(rx.body.counts['🚀']).toBe(1);

    // Allow non-blocking XP + achievement check to settle.
    await new Promise((resolve) => setTimeout(resolve, 200));

    const ach = await request(app)
      .get('/api/auth/achievements')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(ach.status).toBe(200);
    expect(ach.body.xpPoints).toBeGreaterThanOrEqual(2);
    expect(ach.body.badges).toHaveLength(7);
    const sixHunter = ach.body.badges.find((b: { id: string }) => b.id === 'six-hunter');
    expect(sixHunter?.unlocked).toBe(true);
  });

  it('Ask Krikbuzz answers win probability, economical bowler, and last over from DB data', async () => {
    const wp = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: "What is India's winning probability?" });
    expect(wp.status).toBe(200);
    expect(wp.body.answer.toLowerCase()).toContain('estimated');

    const econ = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'Who is the most economical bowler?' });
    expect(econ.status).toBe(200);
    expect(econ.body.answer).toContain('Mitchell Starc');

    const lastOver = await request(app)
      .post(`/api/matches/${matchId}/ask`)
      .send({ question: 'What happened in the last over?' });
    expect(lastOver.status).toBe(200);
    expect(lastOver.body.answer).toContain('11');
  });

  it('rejects FAN users from admin stats and exposes extended telemetry to ADMIN', async () => {
    const fanRes = await request(app)
      .get(`/api/admin/stats?matchId=${matchId}`)
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);

    const adminRes = await request(app)
      .get(`/api/admin/stats?matchId=${matchId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.totalDeliveries).toBe(3);
    expect(adminRes.body.aiHealth).toBeDefined();
    expect(adminRes.body.simulatorHealth).toBeDefined();
    expect(Array.isArray(adminRes.body.recentEvents)).toBe(true);
  });

  it('POST /api/matches enforces ADMIN role and creates a new live match', async () => {
    const fanCreate = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ teamA: 'England', teamB: 'Pakistan', totalOvers: 20 });
    expect(fanCreate.status).toBe(403);

    const slug = `eng-vs-pak-${Date.now()}`;
    const adminCreate = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ id: slug, teamA: 'England', teamB: 'Pakistan', totalOvers: 10 });
    expect(adminCreate.status).toBe(201);
    expect(adminCreate.body.match.id).toBe(slug);
    expect(adminCreate.body.match.currentScore).toBe(0);
    expect(adminCreate.body.match.totalOvers).toBe(10);

    await prisma.match.deleteMany({ where: { id: slug } });
  });
});

