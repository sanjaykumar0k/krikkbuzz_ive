import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { getActiveConnectionCount } from '../websocket/index.js';
import { isRedisPubSubActive } from '../websocket/redisPubSub.js';
import { isGeminiConfigured } from '../ai/geminiClient.js';
import { recordAuditLog } from './audit.service.js';
import {
  buildBallBroadcastPayload,
  generateAndBroadcastBall,
  getSimulatorState,
  pauseSimulator,
  resetSimulatorMatch,
  startSimulator,
} from '../simulator/index.js';
import type { SimulateActionInput } from '../validators/admin.validator.js';

export async function controlSimulation(
  matchId: string,
  input: SimulateActionInput,
  adminId?: string
) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const action = input.action ?? 'step';

  const logAction = async (act: string, desc: string) => {
    if (!adminId) return;
    await recordAuditLog({
      adminId,
      action: act,
      targetType: 'Match',
      targetId: matchId,
      description: desc,
    }).catch(() => undefined);
  };

  if (action === 'pause') {
    const simulator = await pauseSimulator(matchId);
    await logAction('SIMULATOR_PAUSE', `Paused simulator for match ${matchId}.`);
    return {
      action,
      status: 'PAUSED',
      matchId,
      simulator,
      message: 'Simulation paused.',
    };
  }

  if (action === 'start' || action === 'resume') {
    const simulator = await startSimulator(matchId);
    await logAction(
      action === 'start' ? 'SIMULATOR_START' : 'SIMULATOR_RESUME',
      `${action === 'start' ? 'Started' : 'Resumed'} simulator for match ${matchId}.`
    );
    return {
      action,
      status: 'LIVE',
      matchId,
      simulator,
      message: 'Simulation started.',
    };
  }

  if (action === 'reset') {
    const updated = await resetSimulatorMatch(matchId);
    await logAction('MATCH_RESET', `Reset match ${matchId} back to 0/0 (0.0 overs).`);
    return {
      action,
      status: updated.status,
      matchId: updated.id,
      simulator: getSimulatorState(matchId),
      message: 'Match reset to 0/0 (0.0 overs).',
    };
  }

  const result = await generateAndBroadcastBall(matchId);
  await logAction(
    'MANUAL_DELIVERY',
    `Generated manual delivery #${result.ball.seq} (${result.ball.over}.${result.ball.ball}) for match ${matchId}.`
  );
  return {
    action: 'step',
    status: result.match.status,
    matchId: result.match.id,
    simulator: getSimulatorState(matchId),
    ball: buildBallBroadcastPayload(result.ball, result.match),
    overCompleted: result.overCompleted,
    inningsChanged: result.inningsChanged,
    matchCompleted: result.matchCompleted,
    scoredPredictionsCount: result.scoredPredictionsCount,
  };
}

export async function getAdminStats(matchId = 'demo') {
  const [
    totalUsers,
    totalDeliveries,
    totalPredictions,
    scoredPredictions,
    totalChatMessages,
    totalReactions,
    totalPolls,
    recentMessages,
    recentBalls,
    recentAchievements,
    activeChatUsers,
    match,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.ball.count({ where: { matchId } }),
    prisma.prediction.count({ where: { matchId } }),
    prisma.prediction.count({ where: { matchId, points: { not: null } } }),
    prisma.chatMessage.count({ where: { matchId } }),
    prisma.fanReaction.count({ where: { matchId } }),
    prisma.fanPoll.count({ where: { matchId } }),
    prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
    prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'desc' },
      take: 8,
      select: { seq: true, innings: true, over: true, ball: true, runs: true, isWicket: true, batsman: true, createdAt: true },
    }),
    prisma.userAchievement.findMany({
      orderBy: { awardedAt: 'desc' },
      take: 5,
      include: {
        user: { select: { name: true } },
        achievement: { select: { name: true, icon: true } },
      },
    }),
    prisma.chatMessage.findMany({
      where: {
        matchId,
        createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
      },
      distinct: ['userId'],
      select: { userId: true },
    }),
    prisma.match.findUnique({ where: { id: matchId } }),
  ]);

  const simulator = getSimulatorState(matchId);
  const geminiConfigured = isGeminiConfigured();

  const recentEvents = [
    ...recentBalls.slice(0, 5).map((b) => ({
      id: `ball-${b.seq}`,
      type: b.isWicket ? 'wicket' : 'ball',
      title: `Delivery ${b.over}.${b.ball} (I${b.innings})`,
      detail: b.isWicket ? `WICKET! ${b.batsman} dismissed` : `${b.batsman} scored ${b.runs} run(s)`,
      timestamp: b.createdAt.toISOString(),
    })),
    ...recentAchievements.map((a) => ({
      id: `ach-${a.id}`,
      type: 'achievement',
      title: `Badge unlocked: ${a.achievement.icon} ${a.achievement.name}`,
      detail: `Awarded to ${a.user.name}`,
      timestamp: a.awardedAt.toISOString(),
    })),
    ...recentMessages.slice(0, 4).map((m) => ({
      id: `chat-${m.id}`,
      type: 'chat',
      title: `Chat from ${m.user.name}`,
      detail: m.text.slice(0, 80),
      timestamp: m.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 12);

  return {
    totalUsers,
    activeFans: Math.max(getActiveConnectionCount(matchId), activeChatUsers.length),
    activeConnections: getActiveConnectionCount(),
    matchConnections: getActiveConnectionCount(matchId),
    totalDeliveries,
    totalChatMessages,
    totalReactions,
    totalPolls,
    redisPubSubActive: isRedisPubSubActive(),
    aiHealth: {
      status: geminiConfigured ? 'online' : 'fallback',
      geminiConfigured,
      mode: geminiConfigured ? 'Gemini Live API' : 'Deterministic Fallback Engine',
    },
    simulatorHealth: {
      status: simulator.running ? 'running' : 'paused',
      intervalMs: simulator.intervalMs,
      lastBallAt: simulator.lastBallAt,
    },
    simulator,
    match,
    predictions: {
      total: totalPredictions,
      scored: scoredPredictions,
      pending: totalPredictions - scoredPredictions,
    },
    recentMessages,
    recentEvents,
  };
}
