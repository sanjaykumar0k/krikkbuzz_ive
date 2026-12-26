import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import {
  closeWebSocket,
  getActiveConnectionCount,
  initWebSocket,
} from '../src/websocket/index.js';
import {
  generateAndBroadcastBall,
  resetSimulatorMatch,
  stopAllSimulators,
  type BallBroadcastPayload,
} from '../src/simulator/index.js';

const testMatchId = `test-scoring-${Date.now()}`;
const handoffMatchId = `test-handoff-${Date.now()}`;
const loadMatchId = `test-load-${Date.now()}`;

let server: http.Server;
let baseUrl = '';

function connectWs(matchId: string, since = 0): ClientSocket {
  return ioClient(`${baseUrl}/ws`, {
    query: { matchId, since: String(since) },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function waitForEvent<T = unknown>(
  socket: ClientSocket,
  event: string,
  timeoutMs = 10000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for event '${event}' after ${timeoutMs}ms`));
    }, timeoutMs);
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

beforeAll(async () => {
  await prisma.$connect();

  server = http.createServer(app);
  initWebSocket(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to obtain test server address');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;

  // Create isolated test matches
  await prisma.match.createMany({
    data: [
      {
        id: testMatchId,
        name: 'Scoring Engine Test Match',
        teamA: 'India',
        teamB: 'Australia',
        status: MatchStatus.LIVE,
        totalOvers: 1,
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
      {
        id: handoffMatchId,
        name: 'Reconnect Handoff Test Match',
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
      {
        id: loadMatchId,
        name: '50-Client Load Test Match',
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
    ],
  });
});

afterAll(async () => {
  stopAllSimulators();
  await closeWebSocket();
  await new Promise<void>((resolve) => server.close(() => resolve()));

  await prisma.match.deleteMany({
    where: { id: { in: [testMatchId, handoffMatchId, loadMatchId] } },
  });
  await prisma.$disconnect();
});

describe('Phase 2: Cricket Scoring Engine, Simulator & WebSocket Guarantees', () => {
  it('enforces legal vs illegal deliveries, extras, wickets, strike rotation, and innings transitions', async () => {
    // Ball 1: Single (legal -> 1 ball, strike swaps)
    const b1 = await generateAndBroadcastBall(testMatchId, {
      runs: 1,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });
    expect(b1.ball.seq).toBe(1);
    expect(b1.match.currentScore).toBe(1);
    expect(b1.match.legalBalls).toBe(1);
    expect(b1.match.striker).toBe('Yashasvi Jaiswal');

    // Ball 2: Wide (illegal -> still 1 legal ball, score +1)
    const b2 = await generateAndBroadcastBall(testMatchId, {
      runs: 0,
      extras: 1,
      extraType: ExtraType.WIDE,
      isWicket: false,
      wicketType: null,
      isLegal: false,
    });
    expect(b2.ball.seq).toBe(2);
    expect(b2.ball.isLegal).toBe(false);
    expect(b2.match.currentScore).toBe(2);
    expect(b2.match.legalBalls).toBe(1);

    // Ball 3: No-ball with boundary (illegal -> still 1 legal ball, score +5)
    const b3 = await generateAndBroadcastBall(testMatchId, {
      runs: 4,
      extras: 1,
      extraType: ExtraType.NO_BALL,
      isWicket: false,
      wicketType: null,
      isLegal: false,
    });
    expect(b3.ball.seq).toBe(3);
    expect(b3.match.currentScore).toBe(7);
    expect(b3.match.legalBalls).toBe(1);

    // Ball 4: Bye (legal -> 2 legal balls, score +1, strike swaps)
    const b4 = await generateAndBroadcastBall(testMatchId, {
      runs: 0,
      extras: 1,
      extraType: ExtraType.BYE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });
    expect(b4.ball.seq).toBe(4);
    expect(b4.match.legalBalls).toBe(2);
    expect(b4.match.currentScore).toBe(8);

    // Ball 5: Leg-bye (legal -> 3 legal balls, score +2)
    const b5 = await generateAndBroadcastBall(testMatchId, {
      runs: 0,
      extras: 2,
      extraType: ExtraType.LEG_BYE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });
    expect(b5.match.legalBalls).toBe(3);
    expect(b5.match.currentScore).toBe(10);

    // Ball 6: Wicket (legal -> 4 legal balls, wickets = 1, new batter comes in)
    const b6 = await generateAndBroadcastBall(testMatchId, {
      runs: 0,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: true,
      wicketType: 'bowled',
      isLegal: true,
    });
    expect(b6.match.legalBalls).toBe(4);
    expect(b6.match.wickets).toBe(1);
    expect(b6.match.striker).toBe('Virat Kohli');

    // Ball 7: Four (legal -> 5 legal balls, score 14)
    await generateAndBroadcastBall(testMatchId, {
      runs: 4,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });

    // Ball 8: Six -> completes 1-over 1st innings (score 20/1), switches to innings 2 with target 21!
    const b8 = await generateAndBroadcastBall(testMatchId, {
      runs: 6,
      extras: 0,
      extraType: ExtraType.NONE,
      isWicket: false,
      wicketType: null,
      isLegal: true,
    });
    expect(b8.overCompleted).toBe(true);
    expect(b8.inningsChanged).toBe(true);
    expect(b8.match.currentInnings).toBe(2);
    expect(b8.match.battingTeam).toBe('Australia');
    expect(b8.match.bowlingTeam).toBe('India');
    expect(b8.match.targetScore).toBe(21);
    expect(b8.match.currentScore).toBe(0);
    expect(b8.match.legalBalls).toBe(0);

    // Chase down target 21 in innings 2 (four 6s = 24 >= 21)
    let lastResult = b8;
    for (let i = 0; i < 4; i += 1) {
      lastResult = await generateAndBroadcastBall(testMatchId, {
        runs: 6,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: false,
        wicketType: null,
        isLegal: true,
      });
    }
    expect(lastResult.matchCompleted).toBe(true);
    expect(lastResult.match.status).toBe(MatchStatus.COMPLETED);

    // Reset works cleanly
    const reset = await resetSimulatorMatch(testMatchId);
    expect(reset.currentScore).toBe(0);
    expect(reset.lastSeq).toBe(0);
    expect(reset.currentInnings).toBe(1);
    expect(reset.status).toBe(MatchStatus.LIVE);
  });

  it('assigns unique strictly increasing seq numbers under concurrent ball generation', async () => {
    const concurrent = await Promise.all([
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
    ]);

    const seqs = concurrent.map((r) => r.ball.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
  });

  it('replays missed balls in order and performs safe replay-to-live handoff with zero gaps or duplicates', async () => {
    // Already have balls 1..5 in handoffMatchId.
    // Generate balls 6..10 while client is offline!
    for (let i = 0; i < 5; i += 1) {
      await generateAndBroadcastBall(handoffMatchId);
    }

    // Reconnect from since=5 while simultaneously firing live balls 11..14!
    const received: BallBroadcastPayload[] = [];
    const client = connectWs(handoffMatchId, 5);
    client.on('ball', (payload: BallBroadcastPayload) => {
      received.push(payload);
    });

    // Wait briefly for connect handshake and fire concurrent live balls during replay window
    await waitForEvent(client, 'connect');
    const livePromises = [
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
      generateAndBroadcastBall(handoffMatchId),
    ];

    const syncInfo = await waitForEvent<{ matchId: string; lastSeq: number }>(
      client,
      'sync_complete'
    );
    await Promise.all(livePromises);

    // Wait until all 9 balls (6..14) arrive
    const deadline = Date.now() + 5000;
    while (received.length < 9 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }

    client.disconnect();

    expect(syncInfo.matchId).toBe(handoffMatchId);

    const seqs = received.map((b) => b.seq);
    expect(seqs).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14]);

    // Verify exact required payload shape
    const sample = received[0];
    expect(sample.type).toBe('ball');
    expect(sample.matchId).toBe(handoffMatchId);
    expect(typeof sample.innings).toBe('number');
    expect(typeof sample.over).toBe('number');
    expect(typeof sample.ball).toBe('number');
    expect(typeof sample.runs).toBe('number');
    expect(typeof sample.wickets).toBe('number');
    expect(typeof sample.extras).toBe('number');
    expect(typeof sample.commentary).toBe('string');
  });

  it('broadcasts 10 deliveries to 50 concurrent WebSocket clients with zero drops, zero duplicates, and <1s latency', async () => {
    const CLIENT_COUNT = 50;
    const BALL_COUNT = 10;

    const clients: ClientSocket[] = [];
    const receivedByClient: BallBroadcastPayload[][] = Array.from(
      { length: CLIENT_COUNT },
      () => []
    );
    const latenciesMs: number[] = [];

    // Connect all 50 clients and wait for sync_complete on every single one
    const syncPromises: Promise<unknown>[] = [];
    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const socket = connectWs(loadMatchId, 0);
      clients.push(socket);
      socket.on('ball', (payload: BallBroadcastPayload) => {
        const latency = Math.max(0, Date.now() - payload.emittedAt);
        latenciesMs.push(latency);
        receivedByClient[i].push(payload);
      });
      syncPromises.push(waitForEvent(socket, 'sync_complete', 15000));
    }

    await Promise.all(syncPromises);
    expect(getActiveConnectionCount(loadMatchId)).toBe(CLIENT_COUNT);

    // Emit 10 sequential deliveries in real time
    for (let b = 0; b < BALL_COUNT; b += 1) {
      await generateAndBroadcastBall(loadMatchId);
    }

    // Wait for all 50 * 10 = 500 messages to arrive
    const deadline = Date.now() + 10000;
    while (
      receivedByClient.some((arr) => arr.length < BALL_COUNT) &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 25));
    }

    // Verify EVERY client received ALL 10 balls in exact ascending order with zero duplicates
    const expectedSeqs = Array.from({ length: BALL_COUNT }, (_, idx) => idx + 1);
    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const seqs = receivedByClient[i].map((p) => p.seq);
      expect(seqs, `Client ${i} sequence mismatch`).toEqual(expectedSeqs);
    }

    // Measure delivery latency stats
    latenciesMs.sort((a, b) => a - b);
    const avgLatency =
      latenciesMs.reduce((sum, v) => sum + v, 0) / latenciesMs.length;
    const p95Latency = latenciesMs[Math.floor(latenciesMs.length * 0.95)];
    const maxLatency = latenciesMs[latenciesMs.length - 1];

    console.log(
      `[Load Test] ${CLIENT_COUNT} clients x ${BALL_COUNT} balls = ${latenciesMs.length}/500 delivered | avg=${avgLatency.toFixed(1)}ms | p95=${p95Latency.toFixed(1)}ms | max=${maxLatency.toFixed(1)}ms`
    );

    expect(latenciesMs.length).toBe(CLIENT_COUNT * BALL_COUNT);
    expect(maxLatency).toBeLessThan(1000);

    // Clean disconnect
    for (const socket of clients) {
      socket.disconnect();
    }
    await new Promise((r) => setTimeout(r, 150));
    expect(getActiveConnectionCount(loadMatchId)).toBe(0);
  });
});

