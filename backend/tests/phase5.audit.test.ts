import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAndBroadcastBall } from '../src/simulator/index.js';

const matchId = `test-audit-${Date.now()}`;
const suffix = Date.now().toString(36);
const userAEmail = `audit-a-${suffix}@example.com`;
const userBEmail = `audit-b-${suffix}@example.com`;
const userCEmail = `audit-c-${suffix}@example.com`;

let tokenA = '';
let tokenB = '';
let tokenC = '';

beforeAll(async () => {
  await prisma.$connect();

  await prisma.match.create({
    data: {
      id: matchId,
      name: 'Audit Test Match',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 5,
      currentInnings: 1,
      currentScore: 0,
      wickets: 0,
      legalBalls: 0,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Rohit Sharma',
      nonStriker: 'Yashasvi Jaiswal',
      currentBowler: 'Mitchell Starc',
      lastSeq: 0,
    },
  });

  const [resA, resB, resC] = await Promise.all([
    request(app).post('/api/auth/signup').send({ name: 'Exact Player', email: userAEmail, password: 'password123' }),
    request(app).post('/api/auth/signup').send({ name: 'Adjacent Player', email: userBEmail, password: 'password123' }),
    request(app).post('/api/auth/signup').send({ name: 'Wrong Player', email: userCEmail, password: 'password123' }),
  ]);

  tokenA = resA.body.token;
  tokenB = resB.body.token;
  tokenC = resC.body.token;
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { email: { in: [userAEmail, userBEmail, userCEmail] } },
  });
  await prisma.match.deleteMany({ where: { id: matchId } });
  await prisma.$disconnect();
});

describe('Phase 5 Audit: Prediction Scoring, Leaderboard Accuracy & Contract Security', () => {
  it('scores predictions accurately when overs complete (10 exact, 3 adjacent, 0 wrong) and locks started overs', async () => {
    // Submit predictions for Over 0 (before ball 1)
    const pA0 = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    const pB0 = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    const pC0 = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenC}`)
      .send({ innings: 1, over: 0, bucket: '11+' });

    expect(pA0.status).toBe(201);
    expect(pB0.status).toBe(201);
    expect(pC0.status).toBe(201);

    // Pre-submit predictions for Over 1 (so Wrong Player gets 0 points on a non-adjacent bucket)
    await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${tokenC}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });

    // Bowl ball 1 of over 0 (1 run) -> Over 0 must immediately lock!
    await generateAndBroadcastBall(matchId, {
      runs: 1,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });

    const lateUserEmail = `late-${suffix}@example.com`;
    const lateSignup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Late User', email: lateUserEmail, password: 'password123' });
    const lockedRes = await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${lateSignup.body.token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    expect(lockedRes.status).toBe(409);
    await prisma.user.deleteMany({ where: { email: lateUserEmail } });

    // Finish Over 0 with total 8 runs (1 + 0 + 1 + 4 + 2 + 0 = 8 -> bucket '6-10')
    for (const runs of [0, 1, 4, 2, 0]) {
      await generateAndBroadcastBall(matchId, {
        runs,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        wicketType: null,
        isLegal: true,
      });
    }

    // Finish Over 1 with total 14 runs (4 + 6 + 1 + 1 + 2 + 0 = 14 -> bucket '11+')
    for (const runs of [4, 6, 1, 1, 2, 0]) {
      await generateAndBroadcastBall(matchId, {
        runs,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        wicketType: null,
        isLegal: true,
      });
    }

    // Verify Exact Player = 10 + 10 = 20 pts (2/2, 100%)
    // Verify Adjacent Player = 3 + 3 = 6 pts (0/2, 0%)
    // Verify Wrong Player = 3 + 0 = 3 pts (0/2, 0%)
    const lbRes = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lbRes.status).toBe(200);
    const lb = lbRes.body.leaderboard;
    expect(lb).toHaveLength(3);

    expect(lb[0]).toMatchObject({
      rank: 1,
      username: 'Exact Player',
      totalPoints: 20,
      correctPredictions: 2,
      totalPredictions: 2,
      accuracy: 100,
    });
    expect(lb[1]).toMatchObject({
      rank: 2,
      username: 'Adjacent Player',
      totalPoints: 6,
      correctPredictions: 0,
      totalPredictions: 2,
      accuracy: 0,
    });
    expect(lb[2]).toMatchObject({
      rank: 3,
      username: 'Wrong Player',
      totalPoints: 3,
      correctPredictions: 0,
      totalPredictions: 2,
      accuracy: 0,
    });
  });

  it('never leaks passwordHash in API responses', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: userAEmail, password: 'password123' });
    expect(loginRes.status).toBe(200);
    expect(JSON.stringify(loginRes.body)).not.toContain('passwordHash');

    await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ text: 'Clean message for audit check!' });

    const chatRes = await request(app).get(`/api/matches/${matchId}/chat`);
    expect(chatRes.status).toBe(200);
    expect(JSON.stringify(chatRes.body)).not.toContain('passwordHash');

    const lbRes = await request(app).get(`/api/matches/${matchId}/leaderboard`);
    expect(lbRes.status).toBe(200);
    expect(JSON.stringify(lbRes.body)).not.toContain('passwordHash');
  });
});

