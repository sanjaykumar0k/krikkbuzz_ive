import type * as http from 'node:http';
import type { Duplex } from 'node:stream';
import { Server as SocketIOServer, type Namespace, type Socket } from 'socket.io';
import { WebSocket, WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { corsOrigins, env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import type { BallBroadcastPayload } from '../simulator/scoringEngine.js';
import { formatOvers, calculateRunRate } from '../utils/cricket.js';
import {
  closePubSub,
  initRedisPubSub,
  publishBallToBus,
  publishEventToBus,
} from './redisPubSub.js';

interface StreamSender {
  emit: (event: string, data: unknown) => void;
  disconnect: () => void;
}

interface ClientStreamState {
  sender: StreamSender;
  matchId: string;
  phase: 'replaying' | 'live';
  lastSentSeq: number;
  buffer: BallBroadcastPayload[];
  syncGeneration: number;
  user?: { id: string; role: Role; isSuspended: boolean } | null;
}

async function resolveWsUser(rawToken: unknown): Promise<{ id: string; role: Role; isSuspended: boolean } | null> {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return null;
  try {
    const payload = jwt.verify(rawToken.trim(), env.JWT_SECRET) as { sub?: string };
    if (!payload?.sub) return null;
    return await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, isSuspended: true },
    });
  } catch {
    return null;
  }
}

let ioInstance: SocketIOServer | null = null;
let wsNamespace: Namespace | null = null;
let rawWss: WebSocketServer | null = null;
let upgradeListener: ((req: http.IncomingMessage, socket: Duplex, head: Buffer) => void) | null = null;
let attachedHttpServer: http.Server | null = null;

/** Map of matchId -> active connected client stream states (both Socket.IO & native ws). */
const clientsByMatch = new Map<string, Set<ClientStreamState>>();

function getTotalActiveConnections(): number {
  let total = 0;
  for (const set of clientsByMatch.values()) {
    total += set.size;
  }
  return total;
}

export function getActiveConnectionCount(matchId?: string): number {
  if (matchId) {
    return clientsByMatch.get(matchId)?.size ?? 0;
  }
  return getTotalActiveConnections();
}

export function setActiveConnectionCount(_count: number): void {
  // Retained for backward compatibility; count is tracked automatically from connected sockets.
}

function addClient(state: ClientStreamState): void {
  let set = clientsByMatch.get(state.matchId);
  if (!set) {
    set = new Set();
    clientsByMatch.set(state.matchId, set);
  }
  set.add(state);
}

function removeClient(state: ClientStreamState): void {
  const set = clientsByMatch.get(state.matchId);
  if (!set) return;
  set.delete(state);
  if (set.size === 0) {
    clientsByMatch.delete(state.matchId);
  }
}

function emitBallIfNew(state: ClientStreamState, payload: BallBroadcastPayload): void {
  if (payload.seq <= state.lastSentSeq) {
    return;
  }
  state.lastSentSeq = payload.seq;
  state.sender.emit('ball', payload);
}

function parseSinceParam(raw: unknown): number {
  if (typeof raw === 'string') {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  return 0;
}

function deliverBallToLocalClients(payload: BallBroadcastPayload): void {
  const clients = clientsByMatch.get(payload.matchId);
  if (!clients || clients.size === 0) return;

  for (const state of clients) {
    if (state.phase === 'replaying') {
      state.buffer.push(payload);
    } else {
      emitBallIfNew(state, payload);
    }
  }
}

function deliverEventToLocalClients(
  matchId: string,
  event: string,
  data: unknown
): void {
  const clients = clientsByMatch.get(matchId);
  if (!clients || clients.size === 0) return;
  for (const state of clients) {
    state.sender.emit(event, data);
  }
}

function wrapSocketIO(socket: Socket): StreamSender {
  return {
    emit: (event, data) => {
      socket.emit(event, data);
    },
    disconnect: () => {
      socket.disconnect(true);
    },
  };
}

function wrapNativeWs(ws: WebSocket): StreamSender {
  return {
    emit: (event, data) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      // Always emit flat JSON with `type` so raw WebSocket clients see
      // `{ "type": "ball", "seq": 1, ... }` directly.
      const envelope =
        data && typeof data === 'object' && !Array.isArray(data)
          ? { type: event, ...(data as Record<string, unknown>) }
          : { type: event, data };
      ws.send(JSON.stringify(envelope));
    },
    disconnect: () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    },
  };
}

export function initWebSocket(httpServer: http.Server): SocketIOServer {
  // 1. Socket.IO server mounted at /socket.io with namespace /ws
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: corsOrigins.includes('*') ? true : corsOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  const nsp = io.of('/ws');

  nsp.on('connection', (socket) => {
    const query = socket.handshake.query;
    const matchId =
      typeof query.matchId === 'string' && query.matchId.trim().length > 0
        ? query.matchId.trim()
        : 'demo';
    const since = parseSinceParam(query.since);
    const rawToken =
      (socket.handshake.auth as { token?: string } | undefined)?.token ??
      query.token;

    const state: ClientStreamState = {
      sender: wrapSocketIO(socket),
      matchId,
      phase: 'replaying',
      lastSentSeq: since,
      buffer: [],
      syncGeneration: 0,
      user: null,
    };

    // STEP 1: Register live subscription BEFORE querying DB.
    addClient(state);

    let disconnected = false;
    socket.on('disconnect', () => {
      disconnected = true;
      removeClient(state);
    });

    socket.on('resync', (data: { since?: number } | undefined) => {
      const requestedSince = parseSinceParam(data?.since ?? state.lastSentSeq);
      void runReplayToLiveHandoff(state, requestedSince, () => disconnected);
    });

    socket.on('admin_action', async (data: { action?: string } | undefined) => {
      const resolved = state.user ?? (await resolveWsUser(rawToken));
      if (!resolved || resolved.isSuspended || resolved.role !== 'ADMIN') {
        state.sender.emit('ws_error', {
          code: 'FORBIDDEN',
          message: 'Admin privileges are required for admin WebSocket events.',
        });
        return;
      }
      state.sender.emit('admin_ack', {
        ok: true,
        action: data?.action ?? 'ping',
      });
    });

    void (async () => {
      if (rawToken) {
        const user = await resolveWsUser(rawToken);
        if (disconnected) return;
        if (user?.isSuspended) {
          state.sender.emit('ws_error', {
            code: 'ACCOUNT_SUSPENDED',
            message: 'Your account has been suspended.',
          });
          state.sender.disconnect();
          return;
        }
        state.user = user;
      }
      await runReplayToLiveHandoff(state, since, () => disconnected);
    })();
  });

  // 2. Native WebSocket server directly on ws://host/ws?matchId=<id>&since=<seq>
  // so standard `ws` / browser `WebSocket` / Python `websockets` clients work identically.
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const rawMatchId = url.searchParams.get('matchId');
    const matchId = rawMatchId && rawMatchId.trim().length > 0 ? rawMatchId.trim() : 'demo';
    const since = parseSinceParam(url.searchParams.get('since'));
    const rawToken = url.searchParams.get('token');

    const state: ClientStreamState = {
      sender: wrapNativeWs(ws),
      matchId,
      phase: 'replaying',
      lastSentSeq: since,
      buffer: [],
      syncGeneration: 0,
      user: null,
    };

    // STEP 1: Register live subscription BEFORE querying DB.
    addClient(state);

    let disconnected = false;
    ws.on('close', () => {
      disconnected = true;
      removeClient(state);
    });
    ws.on('error', () => {
      disconnected = true;
      removeClient(state);
    });

    // Optional JSON resync or guarded admin_action messages
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; since?: number; action?: string };
        if (msg.type === 'resync') {
          const requestedSince = parseSinceParam(msg.since ?? state.lastSentSeq);
          void runReplayToLiveHandoff(state, requestedSince, () => disconnected);
        } else if (msg.type === 'admin_action') {
          void (async () => {
            const resolved = state.user ?? (await resolveWsUser(rawToken));
            if (!resolved || resolved.isSuspended || resolved.role !== 'ADMIN') {
              state.sender.emit('ws_error', {
                code: 'FORBIDDEN',
                message: 'Admin privileges are required for admin WebSocket events.',
              });
              return;
            }
            state.sender.emit('admin_ack', { ok: true, action: msg.action ?? 'ping' });
          })();
        }
      } catch {
        // Ignore malformed client frames.
      }
    });

    void (async () => {
      if (rawToken) {
        const user = await resolveWsUser(rawToken);
        if (disconnected) return;
        if (user?.isSuspended) {
          state.sender.emit('ws_error', {
            code: 'ACCOUNT_SUSPENDED',
            message: 'Your account has been suspended.',
          });
          state.sender.disconnect();
          return;
        }
        state.user = user;
      }
      await runReplayToLiveHandoff(state, since, () => disconnected);
    })();
  });

  upgradeListener = (req, socket, head) => {
    const pathname = (() => {
      try {
        return new URL(req.url || '/', 'http://localhost').pathname;
      } catch {
        return '/';
      }
    })();

    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
    // Requests to /socket.io are handled directly by Socket.IO's own upgrade listener.
  };

  httpServer.on('upgrade', upgradeListener);
  attachedHttpServer = httpServer;

  // 3. Optional Redis pub/sub scaling bridge (G1).
  if (env.REDIS_URL) {
    void initRedisPubSub(env.REDIS_URL, {
      onBall: deliverBallToLocalClients,
      onEvent: deliverEventToLocalClients,
    });
  }

  ioInstance = io;
  wsNamespace = nsp;
  rawWss = wss;
  return io;
}

async function runReplayToLiveHandoff(
  state: ClientStreamState,
  since: number,
  isDisconnected: () => boolean
): Promise<void> {
  const gen = ++state.syncGeneration;
  const isStale = () => isDisconnected() || state.syncGeneration !== gen;

  state.phase = 'replaying';
  state.lastSentSeq = since;
  state.buffer = [];

  try {
    const match = await prisma.match.findUnique({
      where: { id: state.matchId },
      select: {
        id: true,
        currentScore: true,
        wickets: true,
        legalBalls: true,
        battingTeam: true,
        bowlingTeam: true,
        targetScore: true,
        status: true,
      },
    });

    if (isStale()) return;

    if (!match) {
      state.sender.emit('ws_error', {
        code: 'MATCH_NOT_FOUND',
        message: `Match '${state.matchId}' not found`,
      });
      state.sender.disconnect();
      return;
    }

    // STEP 2: Fetch every missed delivery strictly after `since` in ascending seq order.
    const missedBalls = await prisma.ball.findMany({
      where: {
        matchId: state.matchId,
        seq: { gt: since },
      },
      orderBy: { seq: 'asc' },
    });

    if (isStale()) return;

    // STEP 3: Replay DB balls in ascending sequence order.
    let replayedCount = 0;
    for (const ball of missedBalls) {
      const payload: BallBroadcastPayload = {
        type: 'ball',
        seq: ball.seq,
        matchId: ball.matchId,
        innings: ball.innings,
        over: ball.over,
        ball: ball.ball,
        batsman: ball.batsman,
        bowler: ball.bowler,
        runs: ball.runs,
        wickets: match.wickets,
        extras: ball.extras,
        extraType: ball.extraType,
        isWicket: ball.isWicket,
        wicketType: ball.wicketType,
        isLegal: ball.isLegal,
        commentary: ball.commentary,
        score: match.currentScore,
        overs: formatOvers(match.legalBalls),
        runRate: calculateRunRate(match.currentScore, match.legalBalls),
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        targetScore: match.targetScore,
        status: match.status,
        createdAt: ball.createdAt.toISOString(),
        emittedAt: Date.now(),
      };
      if (payload.seq > state.lastSentSeq) {
        emitBallIfNew(state, payload);
        replayedCount += 1;
      }
    }

    // STEP 4: Atomically drain any live balls buffered while the DB query ran.
    if (state.buffer.length > 0) {
      const pending = state.buffer.sort((a, b) => a.seq - b.seq);
      state.buffer = [];
      for (const bufferedBall of pending) {
        emitBallIfNew(state, bufferedBall);
      }
    }

    // STEP 5: Switch into direct live mode (zero gap, zero duplicates).
    state.phase = 'live';

    state.sender.emit('sync_complete', {
      matchId: state.matchId,
      lastSeq: state.lastSentSeq,
      replayedCount,
    });
  } catch (error) {
    console.error(`WebSocket replay error for match '${state.matchId}':`, error);
    if (!isStale()) {
      state.phase = 'live';
      state.sender.emit('ws_error', {
        code: 'REPLAY_FAILED',
        message: 'Failed to replay missed deliveries.',
      });
    }
  }
}

/**
 * Broadcast a new delivery to local Socket.IO + native WebSocket clients,
 * and publish to Redis (when enabled) so peer instances fan out to their clients.
 */
export function broadcastBall(payload: BallBroadcastPayload): void {
  deliverBallToLocalClients(payload);
  publishBallToBus(payload);
}

export function broadcastEvent(
  matchId: string,
  event: string,
  data: unknown
): void {
  deliverEventToLocalClients(matchId, event, data);
  publishEventToBus(matchId, event, data);
}

/**
 * Broadcast an admin/platform event to every connected client across all matches.
 */
export function broadcastGlobalEvent(event: string, data: unknown): void {
  for (const [matchId, clients] of clientsByMatch.entries()) {
    if (clients.size === 0) continue;
    for (const state of clients) {
      state.sender.emit(event, data);
    }
    publishEventToBus(matchId, event, data);
  }
}

export async function closeWebSocket(): Promise<void> {
  await closePubSub();

  if (attachedHttpServer && upgradeListener) {
    attachedHttpServer.off('upgrade', upgradeListener);
    attachedHttpServer = null;
    upgradeListener = null;
  }

  if (rawWss) {
    await new Promise<void>((resolve) => {
      rawWss!.close(() => resolve());
    });
    rawWss = null;
  }

  if (ioInstance) {
    await new Promise<void>((resolve) => {
      ioInstance!.close(() => resolve());
    });
    ioInstance = null;
    wsNamespace = null;
  }

  clientsByMatch.clear();
}

export function getSocketNamespace(): Namespace | null {
  return wsNamespace;
}

export { deliverBallToLocalClients, deliverEventToLocalClients };
