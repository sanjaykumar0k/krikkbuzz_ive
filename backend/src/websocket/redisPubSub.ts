import crypto from 'node:crypto';
import type { BallBroadcastPayload } from '../simulator/scoringEngine.js';

export interface PubSubEnvelope {
  originId: string;
  kind: 'ball' | 'event';
  matchId: string;
  event?: string;
  payload: unknown;
}

export interface PubSubTransport {
  publish: (channel: string, message: string) => Promise<unknown>;
  subscribe: (
    channel: string,
    onMessage: (channel: string, message: string) => void
  ) => Promise<void>;
  close: () => Promise<void>;
}

const CHANNEL_PREFIX = 'krikbuzz:match:';
const ALL_MATCHES_PATTERN = 'krikbuzz:match:*';

const instanceId = crypto.randomUUID();
let activeTransport: PubSubTransport | null = null;

type RemoteDeliveryHandler = {
  onBall: (payload: BallBroadcastPayload) => void;
  onEvent: (matchId: string, event: string, data: unknown) => void;
};

let remoteHandler: RemoteDeliveryHandler | null = null;

export function getInstanceId(): string {
  return instanceId;
}

export function isRedisPubSubActive(): boolean {
  return activeTransport !== null;
}

/**
 * Attach a custom or Redis pub/sub transport (used both in production via ioredis
 * and in automated tests to verify multi-instance fan-out without echo loops).
 */
export async function attachPubSubTransport(
  transport: PubSubTransport,
  handler: RemoteDeliveryHandler
): Promise<void> {
  activeTransport = transport;
  remoteHandler = handler;

  await transport.subscribe(ALL_MATCHES_PATTERN, (_channel, raw) => {
    handleIncomingPubSubMessage(raw);
  });
}

export function handleIncomingPubSubMessage(raw: string): boolean {
  if (!remoteHandler) return false;
  try {
    const envelope = JSON.parse(raw) as PubSubEnvelope;
    // Drop messages originated by this instance to prevent duplicate broadcast loops.
    if (!envelope || envelope.originId === instanceId) {
      return false;
    }

    if (envelope.kind === 'ball') {
      remoteHandler.onBall(envelope.payload as BallBroadcastPayload);
      return true;
    }

    if (envelope.kind === 'event' && envelope.event) {
      remoteHandler.onEvent(envelope.matchId, envelope.event, envelope.payload);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function publishBallToBus(payload: BallBroadcastPayload): void {
  if (!activeTransport) return;
  const envelope: PubSubEnvelope = {
    originId: instanceId,
    kind: 'ball',
    matchId: payload.matchId,
    payload,
  };
  void activeTransport
    .publish(`${CHANNEL_PREFIX}${payload.matchId}`, JSON.stringify(envelope))
    .catch((err) => {
      console.warn('Redis publishBall failed:', err instanceof Error ? err.message : err);
    });
}

export function publishEventToBus(
  matchId: string,
  event: string,
  data: unknown
): void {
  if (!activeTransport) return;
  const envelope: PubSubEnvelope = {
    originId: instanceId,
    kind: 'event',
    matchId,
    event,
    payload: data,
  };
  void activeTransport
    .publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(envelope))
    .catch((err) => {
      console.warn('Redis publishEvent failed:', err instanceof Error ? err.message : err);
    });
}

export async function initRedisPubSub(
  redisUrl: string,
  handler: RemoteDeliveryHandler
): Promise<boolean> {
  if (!redisUrl || redisUrl.trim().length === 0) {
    return false;
  }

  try {
    const { Redis } = await import('ioredis');
    const publisher = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
    const subscriber = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });

    publisher.on('error', (err) => {
      console.warn('Redis publisher error:', err.message);
    });
    subscriber.on('error', (err) => {
      console.warn('Redis subscriber error:', err.message);
    });

    await Promise.all([publisher.connect(), subscriber.connect()]);

    const transport: PubSubTransport = {
      publish: async (channel, message) => publisher.publish(channel, message),
      subscribe: async (pattern, onMessage) => {
        subscriber.on('pmessage', (_pat, channel, message) => {
          onMessage(channel, message);
        });
        await subscriber.psubscribe(pattern);
      },
      close: async () => {
        await Promise.allSettled([subscriber.quit(), publisher.quit()]);
      },
    };

    await attachPubSubTransport(transport, handler);
    console.log('Redis pub/sub WebSocket scaling bridge active (G1).');
    return true;
  } catch (err) {
    console.warn(
      'Redis pub/sub unavailable; continuing in single-instance WebSocket mode:',
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export async function closePubSub(): Promise<void> {
  if (activeTransport) {
    const transport = activeTransport;
    activeTransport = null;
    remoteHandler = null;
    await transport.close();
  }
}

