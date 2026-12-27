import { Role } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { isGeminiConfigured } from '../ai/geminiClient.js';
import { getMatchPolls } from './poll.service.js';
import { getMatchLeaderboard } from './leaderboard.service.js';
import { broadcastEvent, broadcastGlobalEvent, getActiveConnectionCount } from '../websocket/index.js';
import { isRedisPubSubActive } from '../websocket/redisPubSub.js';
import { getSimulatorState } from '../simulator/index.js';
import { calculateFanLevel } from './gamification.service.js';
import { recordAuditLog } from './audit.service.js';

export async function listAllUsersForAdmin() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      location: true,
      favoriteTeam: true,
      xpPoints: true,
      fanLevel: true,
      isSuspended: true,
      suspendedReason: true,
      createdAt: true,
      _count: {
        select: {
          predictions: true,
          chatMessages: true,
          userAchievements: true,
        },
      },
    },
  });

  return users;
}

export async function changeUserRole(
  adminId: string,
  targetUserId: string,
  newRole: Role
) {
  if (adminId === targetUserId && newRole !== Role.ADMIN) {
    throw new AppError(
      400,
      'Administrators cannot demote their own account.',
      'SELF_DEMOTION_BLOCKED'
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!target) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }

  if (target.role === Role.ADMIN && newRole === Role.FAN) {
    const adminCount = await prisma.user.count({ where: { role: Role.ADMIN } });
    if (adminCount <= 1) {
      throw new AppError(
        400,
        'Cannot demote the last remaining administrator.',
        'LAST_ADMIN_PROTECTED'
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { role: newRole },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isSuspended: true,
      xpPoints: true,
      fanLevel: true,
    },
  });

  await recordAuditLog({
    adminId,
    action: 'USER_ROLE_CHANGE',
    targetType: 'User',
    targetId: targetUserId,
    description: `Changed role of ${target.email} from ${target.role} to ${newRole}.`,
  });

  return updated;
}

export async function setUserSuspensionStatus(
  adminId: string,
  targetUserId: string,
  isSuspended: boolean,
  reason?: string
) {
  if (adminId === targetUserId && isSuspended) {
    throw new AppError(
      400,
      'Administrators cannot suspend their own account.',
      'SELF_SUSPEND_BLOCKED'
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true, role: true, isSuspended: true },
  });
  if (!target) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const cleanReason = reason?.trim() || null;
  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      isSuspended,
      suspendedReason: isSuspended ? cleanReason || 'Suspended by administrator.' : null,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isSuspended: true,
      suspendedReason: true,
    },
  });

  await recordAuditLog({
    adminId,
    action: isSuspended ? 'USER_SUSPEND' : 'USER_REACTIVATE',
    targetType: 'User',
    targetId: targetUserId,
    description: isSuspended
      ? `Suspended ${target.email}. Reason: ${cleanReason || 'Policy violation'}`
      : `Reactivated account ${target.email}.`,
  });

  if (isSuspended) {
    broadcastGlobalEvent('user_suspended', {
      userId: targetUserId,
      reason: cleanReason || 'Your account has been suspended by an administrator.',
    });
  }

  return updated;
}

export async function adjustUserXp(
  adminId: string,
  targetUserId: string,
  delta: number,
  reason: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new AppError(
      400,
      'An explicit reason is required for manual XP adjustments.',
      'REASON_REQUIRED'
    );
  }
  if (!Number.isFinite(delta) || delta === 0) {
    throw new AppError(400, 'XP adjustment must be a non-zero number.', 'INVALID_DELTA');
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true, xpPoints: true },
  });
  if (!target) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const nextXp = Math.max(0, target.xpPoints + Math.round(delta));
  const { level } = calculateFanLevel(nextXp);

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { xpPoints: nextXp, fanLevel: level },
    select: { id: true, name: true, email: true, xpPoints: true, fanLevel: true },
  });

  await recordAuditLog({
    adminId,
    action: 'MANUAL_XP_ADJUSTMENT',
    targetType: 'User',
    targetId: targetUserId,
    description: `Adjusted XP for ${target.email} from ${target.xpPoints} to ${nextXp} (${delta >= 0 ? '+' : ''}${Math.round(delta)}). Reason: ${cleanReason}`,
  });

  return updated;
}

export async function listAllPredictionsForAdmin(matchId?: string) {
  return prisma.prediction.findMany({
    where: matchId ? { matchId } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 150,
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      match: { select: { id: true, name: true } },
    },
  });
}

export async function adjustPredictionScore(
  adminId: string,
  predictionId: string,
  points: number,
  isCorrect: boolean,
  reason: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new AppError(
      400,
      'An explicit reason is required for manual score adjustments.',
      'REASON_REQUIRED'
    );
  }

  const existing = await prisma.prediction.findUnique({
    where: { id: predictionId },
    include: { user: { select: { email: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'Prediction not found', 'PREDICTION_NOT_FOUND');
  }

  const updated = await prisma.prediction.update({
    where: { id: predictionId },
    data: {
      points: Math.max(0, Math.round(points)),
      isCorrect,
      scoredAt: new Date(),
    },
  });

  await recordAuditLog({
    adminId,
    action: 'MANUAL_PREDICTION_ADJUSTMENT',
    targetType: 'Prediction',
    targetId: predictionId,
    description: `Adjusted prediction (${existing.user.email}, match ${existing.matchId}, I${existing.innings} Ov ${existing.over}) from ${existing.points ?? 'unscored'} to ${updated.points} pts. Reason: ${cleanReason}`,
  });

  // Immediately push updated standings to connected user pages.
  const leaderboard = await getMatchLeaderboard(existing.matchId);
  broadcastEvent(existing.matchId, 'leaderboard_update', { leaderboard });

  return updated;
}

export async function listChatForModeration(matchId?: string) {
  return prisma.chatMessage.findMany({
    where: matchId ? { matchId } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      match: { select: { id: true, name: true } },
    },
  });
}

export async function deleteChatMessageAsAdmin(
  adminId: string,
  messageId: string,
  reason?: string
) {
  const existing = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    include: { user: { select: { email: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'Chat message not found', 'MESSAGE_NOT_FOUND');
  }

  await prisma.chatMessage.delete({ where: { id: messageId } });

  broadcastEvent(existing.matchId, 'chat_deleted', {
    messageId,
    matchId: existing.matchId,
  });

  await recordAuditLog({
    adminId,
    action: 'CHAT_MODERATE_DELETE',
    targetType: 'ChatMessage',
    targetId: messageId,
    description: `Removed message by ${existing.user.email} ("${existing.text.slice(0, 60)}"). Reason: ${reason?.trim() || 'Moderation policy'}`,
  });

  return { deleted: true, id: messageId };
}

// Poll CRUD
export async function listPollsForAdmin(matchId?: string) {
  return prisma.fanPoll.findMany({
    where: matchId ? { matchId } : undefined,
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { votes: true } } },
  });
}

export async function createPollAsAdmin(
  adminId: string,
  input: { matchId: string; question: string; options: string[] }
) {
  const optionsClean = input.options.map((o) => o.trim()).filter(Boolean);
  if (!input.question.trim() || optionsClean.length < 2) {
    throw new AppError(400, 'Question and at least 2 options are required.', 'VALIDATION_ERROR');
  }

  const created = await prisma.fanPoll.create({
    data: {
      matchId: input.matchId,
      question: input.question.trim(),
      options: optionsClean.map((label, idx) => ({
        id: `opt-${idx + 1}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 18)}`,
        label,
      })),
      status: 'OPEN',
    },
  });

  await recordAuditLog({
    adminId,
    action: 'POLL_CREATE',
    targetType: 'FanPoll',
    targetId: created.id,
    description: `Created poll "${created.question}" for match ${created.matchId}.`,
  });

  const pollsAfterCreate = await getMatchPolls(created.matchId);
  broadcastEvent(created.matchId, 'poll_update', { polls: pollsAfterCreate });

  return created;
}

export async function updatePollAsAdmin(
  adminId: string,
  pollId: string,
  input: { question?: string; status?: 'OPEN' | 'CLOSED' }
) {
  const existing = await prisma.fanPoll.findUnique({ where: { id: pollId } });
  if (!existing) {
    throw new AppError(404, 'Poll not found', 'POLL_NOT_FOUND');
  }

  const updated = await prisma.fanPoll.update({
    where: { id: pollId },
    data: {
      ...(input.question ? { question: input.question.trim() } : {}),
      ...(input.status ? { status: input.status } : {}),
    },
  });

  await recordAuditLog({
    adminId,
    action: 'POLL_UPDATE',
    targetType: 'FanPoll',
    targetId: pollId,
    description: `Updated poll "${updated.question}" (status: ${updated.status}).`,
  });

  const pollsAfterUpdate = await getMatchPolls(updated.matchId);
  broadcastEvent(updated.matchId, 'poll_update', { polls: pollsAfterUpdate });

  return updated;
}

export async function deletePollAsAdmin(adminId: string, pollId: string) {
  const existing = await prisma.fanPoll.findUnique({ where: { id: pollId } });
  if (!existing) {
    throw new AppError(404, 'Poll not found', 'POLL_NOT_FOUND');
  }

  await prisma.fanPoll.delete({ where: { id: pollId } });

  await recordAuditLog({
    adminId,
    action: 'POLL_DELETE',
    targetType: 'FanPoll',
    targetId: pollId,
    description: `Deleted poll "${existing.question}".`,
  });

  const pollsAfterDelete = await getMatchPolls(existing.matchId);
  broadcastEvent(existing.matchId, 'poll_update', { polls: pollsAfterDelete });

  return { deleted: true, id: pollId };
}

// Achievement CRUD
export async function listAchievementsForAdmin() {
  return prisma.achievement.findMany({
    orderBy: { xpReward: 'asc' },
    include: { _count: { select: { userAchievements: true } } },
  });
}

export async function createAchievementAsAdmin(
  adminId: string,
  input: {
    id?: string;
    name: string;
    description: string;
    icon: string;
    requiredCondition: string;
    xpReward?: number;
  }
) {
  const slug = (input.id?.trim() || input.name.trim())
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  const created = await prisma.achievement.create({
    data: {
      id: slug,
      name: input.name.trim(),
      description: input.description.trim(),
      icon: input.icon.trim() || '🏅',
      requiredCondition: input.requiredCondition.trim(),
      xpReward: Math.max(5, Math.min(500, Math.round(input.xpReward ?? 50))),
    },
  });

  await recordAuditLog({
    adminId,
    action: 'ACHIEVEMENT_CREATE',
    targetType: 'Achievement',
    targetId: created.id,
    description: `Created achievement badge "${created.name}" (+${created.xpReward} XP).`,
  });

  return created;
}

export async function deleteAchievementAsAdmin(adminId: string, id: string) {
  const existing = await prisma.achievement.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'Achievement not found', 'ACHIEVEMENT_NOT_FOUND');
  }

  await prisma.achievement.delete({ where: { id } });

  await recordAuditLog({
    adminId,
    action: 'ACHIEVEMENT_DELETE',
    targetType: 'Achievement',
    targetId: id,
    description: `Deleted achievement badge "${existing.name}".`,
  });

  return { deleted: true, id };
}

export async function getSystemAnalyticsForAdmin() {
  const mem = process.memoryUsage();
  const [
    totalUsers,
    suspendedUsers,
    adminCount,
    totalMatches,
    totalBalls,
    totalPredictions,
    totalMessages,
    totalAuditLogs,
    totalPolls,
    totalBadges,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isSuspended: true } }),
    prisma.user.count({ where: { role: Role.ADMIN } }),
    prisma.match.count(),
    prisma.ball.count(),
    prisma.prediction.count(),
    prisma.chatMessage.count(),
    prisma.auditLog.count(),
    prisma.fanPoll.count(),
    prisma.achievement.count(),
  ]);

  return {
    nodeVersion: process.version,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Number((mem.rss / 1024 / 1024).toFixed(1)),
      heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
      heapTotal: Number((mem.heapTotal / 1024 / 1024).toFixed(1)),
    },
    wsConnections: getActiveConnectionCount(),
    redisPubSubActive: isRedisPubSubActive(),
    aiService: {
      status: isGeminiConfigured() ? 'online' : 'fallback',
      geminiConfigured: isGeminiConfigured(),
      provider: isGeminiConfigured() ? 'Google Gemini API' : 'Deterministic Fallback Engine',
    },
    simulator: getSimulatorState('demo'),
    counts: {
      totalUsers,
      suspendedUsers,
      adminCount,
      totalMatches,
      totalBalls,
      totalPredictions,
      totalMessages,
      totalAuditLogs,
      totalPolls,
      totalBadges,
    },
  };
}

