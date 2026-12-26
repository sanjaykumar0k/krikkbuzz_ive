import * as http from 'node:http';
import { app } from './app.js';
import { env } from './config/env.js';
import { ensureLocalDatabaseIfNeeded } from './config/embeddedDb.js';
import { prisma } from './config/prisma.js';
import { closeWebSocket, initWebSocket } from './websocket/index.js';
import { startSimulator, stopAllSimulators } from './simulator/index.js';

const server = http.createServer(app);
initWebSocket(server);

let embeddedDbHandle: { stop: () => Promise<void> } | null = null;

async function ensureDemoMatchExists() {
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      name: 'India vs Australia - 1st T20I',
      teamA: 'India',
      teamB: 'Australia',
      status: 'LIVE',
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
}

async function bootstrap() {
  try {
    embeddedDbHandle = await ensureLocalDatabaseIfNeeded();
    await prisma.$connect();
    console.log('Connected to PostgreSQL via Prisma.');
    await ensureDemoMatchExists();
  } catch (error) {
    console.error('Failed to connect to PostgreSQL:', error);
    if (embeddedDbHandle) {
      await embeddedDbHandle.stop();
    }
    process.exit(1);
  }

  server.listen(env.PORT, () => {
    console.log(
      `Krikbuzz Live backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`
    );
    console.log(
      `Socket.IO stream ready on ws://localhost:${env.PORT}/ws?matchId=demo&since=0`
    );

    if (env.SIMULATOR_AUTO_START) {
      void startSimulator('demo', env.SIMULATOR_INTERVAL_MS).then((state) => {
        console.log(
          `Background demo simulator started (interval: ${state.intervalMs}ms).`
        );
      });
    }
  });
}

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  stopAllSimulators();
  await closeWebSocket();
  server.close(async () => {
    await prisma.$disconnect();
    if (embeddedDbHandle) {
      await embeddedDbHandle.stop();
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void bootstrap();
