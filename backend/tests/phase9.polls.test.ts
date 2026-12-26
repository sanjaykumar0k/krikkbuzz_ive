import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const matchId = `test-polls-${Date.now()}`;
const email1 = `poll-u1-${Date.now()}@example.com`;
const email2 = `poll-u2-${Date.now()}@example.com`;
let token1 = '';
let token2 = '';

beforeAll(async () => {
  await prisma.$connect();
  await prisma.match.create({
    data: {
      id: matchId,
      name: 'Match Winner Poll Test',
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
      lastSeq: 0,
    },
  });

  const s1 = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'Poll Fan One', email: email1, password: 'password123' });
  token1 = s1.body.token;

  const s2 = await request(app)
    .post('/api/auth/signup')
    .send({ name: 'Poll Fan Two', email: email2, password: 'password123' });
  token2 = s2.body.token;
});

afterAll(async () => {
  await prisma.match.deleteMany({ where: { id: matchId } });
  await prisma.user.deleteMany({ where: { email: { in: [email1, email2] } } });
  await prisma.$disconnect();
});

describe('PostgreSQL Fan Polls API', () => {
  it('enforces auth, prevents duplicate votes (409), and tallies live percentages', async () => {
    const initial = await request(app).get(`/api/matches/${matchId}/polls`);
    expect(initial.status).toBe(200);
    expect(initial.body.polls.length).toBeGreaterThanOrEqual(1);

    const winnerPollId = initial.body.polls[0].id;

    const unauth = await request(app)
      .post(`/api/matches/${matchId}/polls/vote`)
      .send({ pollId: winnerPollId, optionId: 'India' });
    expect(unauth.status).toBe(401);

    const vote1 = await request(app)
      .post(`/api/matches/${matchId}/polls/vote`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ pollId: winnerPollId, optionId: 'India' });
    expect(vote1.status).toBe(201);

    const duplicate = await request(app)
      .post(`/api/matches/${matchId}/polls/vote`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ pollId: winnerPollId, optionId: 'Australia' });
    expect(duplicate.status).toBe(409);

    const vote2 = await request(app)
      .post(`/api/matches/${matchId}/polls/vote`)
      .set('Authorization', `Bearer ${token2}`)
      .send({ pollId: winnerPollId, optionId: 'Australia' });
    expect(vote2.status).toBe(201);

    const winnerPoll = vote2.body.polls.find((p: { id: string }) => p.id === winnerPollId);
    expect(winnerPoll.totalVotes).toBe(2);
    expect(winnerPoll.options[0].percentage).toBe(50);
    expect(winnerPoll.options[1].percentage).toBe(50);

    const badVote = await request(app)
      .post(`/api/matches/${matchId}/polls/vote`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ pollId: winnerPollId, optionId: 'invalid' });
    expect(badVote.status).toBe(400);
  });
});
