import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { resetFanZoneReactions } from '../src/services/chat.service.js';

const matchId = `test-fanzone-${Date.now()}`;
const suffix = Date.now().toString(36);
const userEmail = `fanzone-${suffix}@example.com`;
let token = '';

beforeAll(async () => {
  await prisma.$connect();
  await prisma.match.create({
    data: {
      id: matchId,
      name: 'Fan Zone Test Match',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
      currentInnings: 1,
      currentScore: 12,
      wickets: 0,
      legalBalls: 6,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Rohit Sharma',
      nonStriker: 'Yashasvi Jaiswal',
      currentBowler: 'Pat Cummins',
      lastSeq: 0,
    },
  });

  const signup = await request(app).post('/api/auth/signup').send({
    name: 'Stadium Hype Fan',
    email: userEmail,
    password: 'password123',
  });
  token = signup.body.token;
});

afterAll(async () => {
  resetFanZoneReactions(matchId);
  await prisma.user.deleteMany({ where: { email: userEmail } });
  await prisma.match.deleteMany({ where: { id: matchId } });
  await prisma.$disconnect();
});

describe('Premium Fan Zone API', () => {
  it('returns live summary, top contributors, and handles stadium reactions with validation', async () => {
    await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Massive cheer for India!' });

    await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What a cover drive!' });

    const badReaction = await request(app)
      .post(`/api/matches/${matchId}/reactions`)
      .send({ emoji: 'not-an-emoji' });
    expect(badReaction.status).toBe(400);

    const r1 = await request(app)
      .post(`/api/matches/${matchId}/reactions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ emoji: '🔥' });
    expect(r1.status).toBe(201);
    expect(r1.body.counts['🔥']).toBe(1);

    const r2 = await request(app)
      .post(`/api/matches/${matchId}/reactions`)
      .send({ emoji: '🔥' });
    expect(r2.status).toBe(201);
    expect(r2.body.counts['🔥']).toBe(2);

    const summary = await request(app).get(`/api/matches/${matchId}/fanzone`);
    expect(summary.status).toBe(200);
    expect(summary.body.totalMessages).toBe(2);
    expect(summary.body.reactions['🔥']).toBe(2);
    expect(summary.body.topContributors[0]).toMatchObject({
      name: 'Stadium Hype Fan',
      messageCount: 2,
    });
  });

  it('keeps Fan Chat human-only without posting AI bot replies in the chat box', async () => {
    const askRes = await request(app)
      .post(`/api/matches/${matchId}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '@ai what is the current score?' });
    expect(askRes.status).toBe(201);

    await new Promise((r) => setTimeout(r, 150));

    const chatRes = await request(app).get(`/api/matches/${matchId}/chat`);
    const aiMessage = chatRes.body.messages.find(
      (m: { user: { name: string } }) => m.user.name === 'Krikbuzz AI'
    );
    expect(aiMessage).toBeUndefined();
  });
});

