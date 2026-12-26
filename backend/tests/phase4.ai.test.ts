import http from 'node:http';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import request from 'supertest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { resetChatRateLimits } from '../src/middleware/rateLimit.middleware.js';
import {
  generateBallCommentary,
  moderateChatMessage,
} from '../src/ai/index.js';
import { askMatch } from '../src/services/ask.service.js';
import { generateAndBroadcastBall } from '../src/simulator/index.js';
import { closeWebSocket, initWebSocket } from '../src/websocket/index.js';

const testMatchId = `test-ai-${Date.now()}`;
const testUserEmail = `ai-fan-${Date.now()}@example.com`;

let server: http.Server;
let baseUrl = '';
let fanToken = '';
let originalApiKey = '';

function makeGeminiResponse(text: string): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text }],
          },
        },
      ],
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

beforeAll(async () => {
  originalApiKey = env.GEMINI_API_KEY;
  await prisma.$connect();

  server = http.createServer(app);
  initWebSocket(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to start AI test server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;

  await prisma.match.create({
    data: {
      id: testMatchId,
      name: 'India vs Australia - AI Test Match',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
      currentInnings: 1,
      currentScore: 10,
      wickets: 0,
      legalBalls: 2,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Virat Kohli',
      nonStriker: 'Rohit Sharma',
      currentBowler: 'Pat Cummins',
      lastSeq: 2,
    },
  });

  await prisma.ball.createMany({
    data: [
      {
        matchId: testMatchId,
        seq: 1,
        innings: 1,
        over: 0,
        ball: 1,
        batsman: 'Rohit Sharma',
        bowler: 'Pat Cummins',
        runs: 4,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        isLegal: true,
        commentary: 'Crisp four through cover.',
      },
      {
        matchId: testMatchId,
        seq: 2,
        innings: 1,
        over: 0,
        ball: 2,
        batsman: 'Virat Kohli',
        bowler: 'Pat Cummins',
        runs: 6,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        isLegal: true,
        commentary: 'Huge six down the ground!',
      },
    ],
  });

  const signupRes = await request(app).post('/api/auth/signup').send({
    name: 'AI Tester',
    email: testUserEmail,
    password: 'password123',
  });
  expect(signupRes.status).toBe(201);
  fanToken = signupRes.body.token;
});

afterEach(() => {
  vi.restoreAllMocks();
  resetChatRateLimits();
  (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = originalApiKey;
});

afterAll(async () => {
  await closeWebSocket();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.user.deleteMany({ where: { email: testUserEmail } });
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.$disconnect();
});

describe('Phase 4: Google Gemini AI Integration', () => {
  it('generates async Gemini commentary WITHOUT blocking live WebSocket ball broadcast', async () => {
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = 'test-gemini-key';

    const AI_DELAY_MS = 350;
    const expectedLine = 'What a screaming cover drive from Kohli, racing away for four!';

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, AI_DELAY_MS));
      return makeGeminiResponse(expectedLine);
    });

    const socket: ClientSocket = ioClient(`${baseUrl}/ws`, {
      query: { matchId: testMatchId, since: '2' },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });

    const ballReceivedAt: number[] = [];
    const commentaryUpdatePromise = new Promise<{
      seq: number;
      commentary: string;
      source: string;
    }>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for commentary_update')), 4000);
      socket.once('commentary_update', (data) => {
        clearTimeout(t);
        resolve(data);
      });
    });

    const ballPromise = new Promise<{ seq: number; commentary: string }>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for live ball')), 3000);
      socket.once('ball', (data) => {
        ballReceivedAt.push(Date.now());
        clearTimeout(t);
        resolve(data);
      });
    });

    await new Promise<void>((resolve) => socket.once('sync_complete', () => resolve()));

    const startedAt = Date.now();
    const generated = await generateAndBroadcastBall(testMatchId, {
      runs: 4,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });
    const ballPayload = await ballPromise;
    const broadcastElapsedMs = ballReceivedAt[0] - startedAt;

    // Live ball MUST arrive well before the 350ms AI delay finishes!
    expect(ballPayload.seq).toBe(generated.ball.seq);
    expect(broadcastElapsedMs).toBeLessThan(AI_DELAY_MS);

    // Once detached Gemini call finishes, commentary_update is broadcast & saved to PostgreSQL
    const update = await commentaryUpdatePromise;
    expect(update.seq).toBe(generated.ball.seq);
    expect(update.commentary).toBe(expectedLine);
    expect(update.source).toBe('gemini');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const dbBall = await prisma.ball.findUnique({ where: { id: generated.ball.id } });
    expect(dbBall?.commentary).toBe(expectedLine);

    socket.disconnect();
  });

  it('falls back safely to deterministic commentary when Gemini fails', async () => {
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = 'test-gemini-key';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('Internal error', { status: 500 })
    );

    const result = await generateBallCommentary({
      seq: 99,
      over: 1,
      ball: 1,
      batsman: 'Virat Kohli',
      bowler: 'Pat Cummins',
      runs: 6,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
    });

    expect(result.source).toBe('fallback');
    expect(result.text.toUpperCase()).toContain('SIX');
  });

  it('grounds Ask the Match in verified PostgreSQL stats when calling Gemini', async () => {
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = 'test-gemini-key';

    let capturedBody = '';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedBody = String(init?.body ?? '');
      return makeGeminiResponse('Virat Kohli is the top scorer with 6 runs.');
    });

    const res = await askMatch(testMatchId, 'Who is the top scorer?');
    expect(res.answer).toContain('Virat Kohli');

    // Assert prompt sent to Gemini includes verified DB stats & strict grounding rules
    expect(capturedBody).toContain('Virat Kohli');
    expect(capturedBody).toContain('Rohit Sharma');
    expect(capturedBody).toContain('partnership');
    expect(capturedBody).toContain('NEVER use general cricket knowledge');
  });

  it('handles partnership, boundaries, and refuses unsupported questions in fallback mode', async () => {
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = '';

    const partnershipRes = await askMatch(testMatchId, 'What is the current partnership?');
    expect(partnershipRes.answer.toLowerCase()).toContain('partnership');
    expect(partnershipRes.answer).toContain('14'); // 10 + 4 from async commentary test

    const boundaryRes = await askMatch(testMatchId, 'Who scored the most boundaries?');
    expect(boundaryRes.answer.toLowerCase()).toContain('boundar');

    const refusedRes = await askMatch(
      testMatchId,
      'What is Virat Kohli career batting average in Test cricket?'
    );
    expect(refusedRes.answer.toLowerCase()).toContain('not available');
  });

  it('uses Gemini moderation to reject abusive chat (HTTP 422, not saved) and allow clean chat (HTTP 201)', async () => {
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = 'test-gemini-key';

    // 1. Gemini rejects subtle harassment -> HTTP 422 & NOT persisted in DB
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeGeminiResponse(
        JSON.stringify({
          allowed: false,
          reason: 'Harassing message rejected by AI moderator.',
        })
      )
    );

    const blockedText = 'Get out of here nobody wants your opinions around here';
    const blockedRes = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: blockedText });

    expect(blockedRes.status).toBe(422);
    expect(blockedRes.body.error).toContain('AI moderator');

    const persistedBlocked = await prisma.chatMessage.findFirst({
      where: { matchId: testMatchId, text: blockedText },
    });
    expect(persistedBlocked).toBeNull();

    // 2. Gemini approves clean cricket message -> HTTP 201 & persisted in DB
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeGeminiResponse(JSON.stringify({ allowed: true, reason: '' }))
    );

    const cleanText = 'What a thrilling start from India!';
    const okRes = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: cleanText });

    expect(okRes.status).toBe(201);
    const persistedClean = await prisma.chatMessage.findFirst({
      where: { matchId: testMatchId, text: cleanText },
    });
    expect(persistedClean).not.toBeNull();

    // 3. Gemini outage falls back safely to deterministic filter
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));
    const fallbackAllowed = await moderateChatMessage('Go Australia, nice bowling!');
    expect(fallbackAllowed.allowed).toBe(true);
    expect(fallbackAllowed.source).toBe('fallback');

    const fallbackBlocked = await moderateChatMessage('you are an idiot');
    expect(fallbackBlocked.allowed).toBe(false);
    expect(fallbackBlocked.source).toBe('fallback');
  });
});

