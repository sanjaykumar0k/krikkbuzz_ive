import * as http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { ExtraType, MatchStatus } from '@prisma/client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import {
  broadcastBall,
  closeWebSocket,
  deliverBallToLocalClients,
  deliverEventToLocalClients,
  getActiveConnectionCount,
  initWebSocket,
} from '../src/websocket/index.js';
import {
  attachPubSubTransport,
  closePubSub,
  handleIncomingPubSubMessage,
  type PubSubEnvelope,
} from '../src/websocket/redisPubSub.js';
import {
  buildBallBroadcastPayload,
  generateAndBroadcastBall,
  stopAllSimulators,
} from '../src/simulator/index.js';

const rawWsMatchId = `test-rawws-${Date.now()}`;
const loadWsMatchId = `test-rawload-${Date.now()}`;
const summaryMatchId = `test-summary-${Date.now()}`;
const pubsubMatchId = `test-pubsub-${Date.now()}`;

let server: http.Server;
let wsBaseUrl = '';

interface RawMessage {
  type: string;
  seq?: number;
  [key: string]: unknown;
}

function connectNativeWs(matchId: string, since = 0): WebSocket {
  return new WebSocket(`${wsBaseUrl}/ws?matchId=${matchId}&since=${since}`);
}

function waitForJsonMessage(
  ws: WebSocket,
  predicate: (msg: RawMessage) => boolean,
  timeoutMs = 10000
): Promise<RawMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for WebSocket message after ${timeoutMs}ms`));
    }, timeoutMs);

    const listener = (raw: WebSocket.RawData) => {
      try {
        const parsed = JSON.parse(raw.toString()) as RawMessage;
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', listener);
          resolve(parsed);
        }
      } catch {
        // Ignore non-JSON frames.
      }
    };

    ws.on('message', listener);
  });
}

beforeAll(async () => {
  await prisma.$connect();

  server = http.createServer(app);
  initWebSocket(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to start native WS test server');
  }
  wsBaseUrl = `ws://127.0.0.1:${addr.port}`;

  await prisma.match.createMany({
    data: [rawWsMatchId, loadWsMatchId, pubsubMatchId].map((id) => ({
      id,
      name: `Test Match ${id}`,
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
    })),
  });

  await prisma.match.create({
    data: {
      id: summaryMatchId,
      name: 'Innings Summary Test Match',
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
      currentBowler: 'Pat Cummins',
      lastSeq: 0,
    },
  });
});

afterAll(async () => {
  stopAllSimulators();
  await closePubSub();
  await closeWebSocket();
  await new Promise<void>((resolve) => server.close(() => resolve()));

  await prisma.match.deleteMany({
    where: { id: { in: [rawWsMatchId, loadWsMatchId, summaryMatchId, pubsubMatchId] } },
  });
  await prisma.$disconnect();
});

describe('Phase 6: Native /ws, G1 Redis Pub/Sub & G2 AI Innings Summary', () => {
  it('replays missed balls and performs zero-gap live handoff over native WebSocket /ws', async () => {
    // Generate balls 1..5 before client connects
    for (let i = 0; i < 5; i += 1) {
      await generateAndBroadcastBall(rawWsMatchId);
    }

    const received: RawMessage[] = [];
    const ws = connectNativeWs(rawWsMatchId, 2);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as RawMessage;
      if (msg.type === 'ball') {
        received.push(msg);
      }
    });

    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    const livePromises = [
      generateAndBroadcastBall(rawWsMatchId),
      generateAndBroadcastBall(rawWsMatchId),
      generateAndBroadcastBall(rawWsMatchId),
    ];

    await Promise.all(livePromises);

    const deadline = Date.now() + 5000;
    while (received.length < 6 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }

    ws.close();
    expect(received.map((m) => m.seq)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(received[0].type).toBe('ball');
    expect(typeof received[0].seq).toBe('number');
  });

  it('fans out 10 balls to 50 concurrent native WebSocket /ws clients with zero drops and <1s latency', async () => {
    const CLIENT_COUNT = 50;
    const BALL_COUNT = 10;

    const clients: WebSocket[] = [];
    const receivedByClient: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
    const latenciesMs: number[] = [];
    const syncPromises: Promise<RawMessage>[] = [];

    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const ws = connectNativeWs(loadWsMatchId, 0);
      clients.push(ws);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as RawMessage;
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          if (typeof msg.emittedAt === 'number') {
            latenciesMs.push(Math.max(0, Date.now() - msg.emittedAt));
          }
          receivedByClient[i].push(msg.seq);
        }
      });
      syncPromises.push(waitForJsonMessage(ws, (m) => m.type === 'sync_complete', 15000));
    }

    await Promise.all(syncPromises);
    expect(getActiveConnectionCount(loadWsMatchId)).toBe(CLIENT_COUNT);

    for (let b = 0; b < BALL_COUNT; b += 1) {
      await generateAndBroadcastBall(loadWsMatchId);
    }

    const deadline = Date.now() + 10000;
    while (receivedByClient.some((a) => a.length < BALL_COUNT) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
    }

    const expected = Array.from({ length: BALL_COUNT }, (_, idx) => idx + 1);
    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      expect(receivedByClient[i], `Native WS client ${i} mismatch`).toEqual(expected);
    }

    latenciesMs.sort((a, b) => a - b);
    const avg = latenciesMs.reduce((s, v) => s + v, 0) / latenciesMs.length;
    const max = latenciesMs[latenciesMs.length - 1];
    console.log(
      `[Native WS Load Test] 50 clients x 10 balls = ${latenciesMs.length}/500 | avg=${avg.toFixed(1)}ms | max=${max.toFixed(1)}ms`
    );
    expect(max).toBeLessThan(1000);

    for (const ws of clients) ws.close();
  });

  it('publishes balls to G1 Redis pub/sub bus, drops self-echo, and fans out remote peer messages', async () => {
    const published: Array<{ channel: string; message: string }> = [];
    let subscribeCallback: ((channel: string, msg: string) => void) | null = null;

    await attachPubSubTransport(
      {
        publish: async (channel, message) => {
          published.push({ channel, message });
          // Simulate Redis echoing back to self
          subscribeCallback?.(channel, message);
        },
        subscribe: async (_pattern, cb) => {
          subscribeCallback = cb;
        },
        close: async () => undefined,
      },
      {
        onBall: deliverBallToLocalClients,
        onEvent: deliverEventToLocalClients,
      }
    );

    const receivedSeqs: number[] = [];
    const ws = connectNativeWs(pubsubMatchId, 0);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as RawMessage;
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        receivedSeqs.push(msg.seq);
      }
    });
    await waitForJsonMessage(ws, (m) => m.type === 'sync_complete');

    const getBallPublishes = () =>
      published.filter((p) => {
        try {
          return (JSON.parse(p.message) as PubSubEnvelope).kind === 'ball';
        } catch {
          return false;
        }
      });

    // Local ball broadcast -> delivered once locally + published once to Redis (echo ignored)
    const generated = await generateAndBroadcastBall(pubsubMatchId);
    expect(getBallPublishes().length).toBe(1);
    expect(getBallPublishes()[0].channel).toBe(`krikbuzz:match:${pubsubMatchId}`);

    // Simulate a ball arriving from a DIFFERENT backend instance over Redis pub/sub
    const remoteEnvelope: PubSubEnvelope = {
      originId: 'remote-instance-2',
      kind: 'ball',
      matchId: pubsubMatchId,
      payload: {
        ...buildBallBroadcastPayload(generated.ball, generated.match),
        seq: 99,
      },
    };
    const forwarded = handleIncomingPubSubMessage(JSON.stringify(remoteEnvelope));
    expect(forwarded).toBe(true);

    // Self-originated envelope must be dropped (returns false)
    const selfParsed = JSON.parse(getBallPublishes()[0].message) as PubSubEnvelope;
    expect(handleIncomingPubSubMessage(JSON.stringify(selfParsed))).toBe(false);

    const deadline = Date.now() + 3000;
    while (receivedSeqs.length < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 20));
    }

    expect(receivedSeqs).toEqual([1, 99]);

    // Sanity check direct broadcastBall publishes cleanly
    broadcastBall({ ...buildBallBroadcastPayload(generated.ball, generated.match), seq: 100 });
    expect(getBallPublishes().length).toBe(2);

    ws.close();
    await closePubSub();
  });

  it('generates, persists, broadcasts, and serves a G2 AI innings summary with 3 grounded highlights when innings 1 ends', async () => {
    const ws = connectNativeWs(summaryMatchId, 0);
    await waitForJsonMessage(ws, (m) => m.type === 'sync_complete');

    const summaryEventPromise = waitForJsonMessage(
      ws,
      (m) => m.type === 'innings_summary',
      8000
    );

    // Bowl 6 legal balls (1 over -> completes innings 1 with 18/1)
    const deliveries = [
      { runs: 4, isWicket: false, wicketType: null },
      { runs: 6, isWicket: false, wicketType: null },
      { runs: 1, isWicket: false, wicketType: null },
      { runs: 0, isWicket: true, wicketType: 'bowled' },
      { runs: 4, isWicket: false, wicketType: null },
      { runs: 3, isWicket: false, wicketType: null },
    ];

    for (const d of deliveries) {
      await generateAndBroadcastBall(summaryMatchId, {
        runs: d.runs,
        extras: 0,
        extraType: ExtraType.NONE,
        isWicket: d.isWicket,
        wicketType: d.wicketType,
        isLegal: true,
      });
    }

    const event = await summaryEventPromise;
    expect(event.innings).toBe(1);
    expect(event.score).toBe(18);
    expect(event.wickets).toBe(1);
    expect(Array.isArray(event.highlights)).toBe(true);
    expect((event.highlights as string[]).length).toBe(3);

    const apiRes = await request(app).get(`/api/matches/${summaryMatchId}/summaries`);
    expect(apiRes.status).toBe(200);
    expect(apiRes.body.summaries).toHaveLength(1);
    expect(apiRes.body.summaries[0].score).toBe(18);
    expect(apiRes.body.summaries[0].highlights).toHaveLength(3);

    ws.close();
  });
});

