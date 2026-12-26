import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAndBroadcastBall } from '../src/simulator/index.js';

const matchId = `test-pred-insights-${Date.now()}`;
const suffix = Date.now().toString(36);
const u1Email = `pred1-${suffix}@example.com`;
const u2Email = `pred2-${suffix}@example.com`;

let u1Token = '';
let u2Token = '';

beforeAll(async () => {
  await prisma.$connect();

  await prisma.match.create({
    data: {
      id: matchId,
      name: 'Premium Prediction Insights Match',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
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

  const [r1, r2] = await Promise.all([
    request(app).post('/api/auth/signup').send({ name: 'Predictor One', email: u1Email, password: 'password123' }),
    request(app).post('/api/auth/signup').send({ name: 'Predictor Two', email: u2Email, password: 'password123' }),
  ]);

  u1Token = r1.body.token;
  u2Token = r2.body.token;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: [u1Email, u2Email] } } });
  await prisma.match.deleteMany({ where: { id: matchId } });
  await prisma.$disconnect();
});

describe('Premium Prediction Insights & Enriched History', () => {
  it('computes live crowd consensus, real over-by-over analytics, actual runs, streaks, rank, and tier', async () => {
    // Both users predict Over 0 (u1 exact '6-10', u2 adjacent '11+')
    await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${u1Token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });

    await request(app)
      .post(`/api/matches/${matchId}/predictions`)
      .set('Authorization', `Bearer ${u2Token}`)
      .send({ innings: 1, over: 0, bucket: '11+' });

    // Check public consensus BEFORE over 0 starts: 50% '6-10', 50% '11+'
    const preInsights = await request(app).get(`/api/matches/${matchId}/predictions/insights`);
    expect(preInsights.status).toBe(200);
    expect(preInsights.body.phase).toBe('Powerplay');
    expect(preInsights.body.consensus.totalVotes).toBe(2);
    expect(preInsights.body.consensus.distribution.find((d: { bucket: string }) => d.bucket === '6-10').percentage).toBe(50);
    expect(preInsights.body.consensus.distribution.find((d: { bucket: string }) => d.bucket === '11+').percentage).toBe(50);

    // Bowl Over 0 totaling 8 runs (bucket '6-10') with 1 wicket
    for (const ball of [
      { runs: 4, isWicket: false },
      { runs: 0, isWicket: true },
      { runs: 1, isWicket: false },
      { runs: 2, isWicket: false },
      { runs: 1, isWicket: false },
      { runs: 0, isWicket: false },
    ]) {
      await generateAndBroadcastBall(matchId, {
        runs: ball.runs,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: ball.isWicket,
        wicketType: ball.isWicket ? 'bowled' : null,
        isLegal: true,
      });
    }

    // Check authenticated insights for Predictor One
    const insightsRes = await request(app)
      .get(`/api/matches/${matchId}/predictions/insights`)
      .set('Authorization', `Bearer ${u1Token}`);

    expect(insightsRes.status).toBe(200);
    expect(insightsRes.body.recentOvers).toHaveLength(1);
    expect(insightsRes.body.recentOvers[0]).toMatchObject({
      over: 0,
      runs: 8,
      wickets: 1,
      boundaries: 1,
      bucket: '6-10',
    });
    expect(insightsRes.body.averageRunsPerOver).toBe(8);
    expect(insightsRes.body.userStats).toMatchObject({
      totalPoints: 10,
      exactCount: 1,
      accuracy: 100,
      currentStreak: 1,
      bestStreak: 1,
      tier: 'Analyst',
      rank: 1,
      totalPlayers: 2,
    });
    expect(insightsRes.body.userPredictions[0]).toMatchObject({
      bucket: '6-10',
      actualRuns: 8,
      actualBucket: '6-10',
      points: 10,
      isCorrect: true,
    });
  });
});

