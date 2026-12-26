import { MatchStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { getMatchLeaderboard } from '../services/leaderboard.service.js';
import {
  getMatchPredictionAnalytics,
  getWinProbabilityReport,
  persistAnalyticsSnapshot,
} from '../services/intelligence.service.js';
import { recordShotLocationForBall } from '../services/shotMap.service.js';
import { broadcastBall, broadcastEvent } from '../websocket/index.js';
import {
  generateAndPersistInningsSummary,
  scheduleAsyncCommentaryUpdate,
} from '../ai/index.js';
import {
  applyDelivery,
  buildBallBroadcastPayload,
  resetMatchState,
  type BallOutcome,
  type GeneratedBallResult,
} from './scoringEngine.js';

export interface SimulatorState {
  matchId: string;
  running: boolean;
  intervalMs: number;
  lastBallAt: string | null;
}

const activeTimers = new Map<string, NodeJS.Timeout>();
const lastBallTimestamps = new Map<string, string>();
const inFlightTicks = new Set<string>();

/**
 * Generate one ball, persist it atomically in PostgreSQL, broadcast IMMEDIATELY
 * over WebSocket, and trigger non-blocking post-broadcast work (AI commentary,
 * leaderboard update notifications).
 */
export async function generateAndBroadcastBall(
  matchId: string,
  explicitOutcome?: BallOutcome,
  options?: { allowAutoRestart?: boolean }
): Promise<GeneratedBallResult> {
  const result = await applyDelivery(matchId, explicitOutcome, options);
  const payload = buildBallBroadcastPayload(result.ball, result.match);

  // 1. Broadcast immediately — never blocked by AI commentary or leaderboard queries.
  broadcastBall(payload);
  lastBallTimestamps.set(matchId, new Date().toISOString());

  // 2. Non-blocking match status updates + G2 AI innings summary on innings end / match completion.
  if (result.inningsChanged || result.matchCompleted) {
    broadcastEvent(matchId, 'match_status', {
      matchId,
      status: result.match.status,
      innings: result.match.currentInnings,
      battingTeam: result.match.battingTeam,
      bowlingTeam: result.match.bowlingTeam,
      targetScore: result.match.targetScore,
    });

    const finishedInnings = result.ball.innings;
    setImmediate(() => {
      void generateAndPersistInningsSummary(matchId, finishedInnings).catch((err) => {
        console.error('Failed to generate innings summary:', err);
      });
    });
  }

  // 3. Non-blocking leaderboard broadcast whenever predictions were scored.
  if (result.overCompleted || result.scoredPredictionsCount > 0) {
    void getMatchLeaderboard(matchId)
      .then((leaderboard) => {
        broadcastEvent(matchId, 'leaderboard_update', {
          matchId,
          leaderboard,
        });
      })
      .catch((err) => {
        console.error('Failed to broadcast leaderboard update:', err);
      });
  }

  // 4. Asynchronous Gemini AI commentary update — strictly detached from the
  // WebSocket broadcast path so delivery latency is never impacted.
  scheduleAsyncCommentaryUpdate(result.ball);

  // 5. Non-blocking Krikbuzz Live 2.0 intelligence & simulated shot-map updates.
  setImmediate(() => {
    void recordShotLocationForBall(result.ball).catch((err) => {
      console.error('Failed to record simulated shot location:', err);
    });

    void getWinProbabilityReport(matchId)
      .then((wp) => {
        broadcastEvent(matchId, 'win_probability', wp);
      })
      .catch(() => undefined);

    if (result.overCompleted || result.inningsChanged || result.matchCompleted || result.ball.isWicket) {
      void getMatchPredictionAnalytics(matchId)
        .then((analytics) => {
          broadcastEvent(matchId, 'match_prediction', analytics);
        })
        .catch(() => undefined);

      void persistAnalyticsSnapshot(matchId).catch(() => undefined);
    }
  });

  return result;
}

export async function startSimulator(
  matchId = 'demo',
  intervalMs = env.SIMULATOR_INTERVAL_MS
): Promise<SimulatorState> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  await prisma.match.update({
    where: { id: matchId },
    data: { status: MatchStatus.LIVE },
  });

  if (activeTimers.has(matchId)) {
    return getSimulatorState(matchId);
  }

  const safeInterval = Math.max(500, intervalMs);
  const timer = setInterval(() => {
    if (inFlightTicks.has(matchId)) return;
    inFlightTicks.add(matchId);

    void generateAndBroadcastBall(matchId, undefined, {
      allowAutoRestart: matchId === 'demo',
    })
      .catch((err) => {
        console.error(`Simulator tick failed for match '${matchId}':`, err);
      })
      .finally(() => {
        inFlightTicks.delete(matchId);
      });
  }, safeInterval);

  timer.unref?.();
  activeTimers.set(matchId, timer);

  broadcastEvent(matchId, 'match_status', {
    matchId,
    status: MatchStatus.LIVE,
    simulatorRunning: true,
  });

  return getSimulatorState(matchId, safeInterval);
}

export async function pauseSimulator(matchId = 'demo'): Promise<SimulatorState> {
  const timer = activeTimers.get(matchId);
  if (timer) {
    clearInterval(timer);
    activeTimers.delete(matchId);
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  await prisma.match.update({
    where: { id: matchId },
    data: { status: MatchStatus.PAUSED },
  });

  broadcastEvent(matchId, 'match_status', {
    matchId,
    status: MatchStatus.PAUSED,
    simulatorRunning: false,
  });

  return getSimulatorState(matchId);
}

export async function resetSimulatorMatch(matchId = 'demo') {
  const wasRunning = activeTimers.has(matchId);
  const timer = activeTimers.get(matchId);
  if (timer) {
    clearInterval(timer);
    activeTimers.delete(matchId);
  }

  const match = await resetMatchState(matchId);
  lastBallTimestamps.delete(matchId);

  broadcastEvent(matchId, 'match_reset', {
    matchId,
    status: match.status,
    lastSeq: match.lastSeq,
  });

  if (wasRunning) {
    await startSimulator(matchId);
  }

  return match;
}

export function stopAllSimulators(): void {
  for (const [matchId, timer] of activeTimers.entries()) {
    clearInterval(timer);
    activeTimers.delete(matchId);
  }
}

export function getSimulatorState(
  matchId: string,
  intervalMs = env.SIMULATOR_INTERVAL_MS
): SimulatorState {
  return {
    matchId,
    running: activeTimers.has(matchId),
    intervalMs,
    lastBallAt: lastBallTimestamps.get(matchId) ?? null,
  };
}

