import { prisma } from '../config/prisma.js';
import { moderateChatMessage } from '../ai/index.js';
import { AppError } from '../utils/appError.js';
import { broadcastEvent, getActiveConnectionCount } from '../websocket/index.js';
import { formatOvers } from '../utils/cricket.js';
import { awardXp, checkAndAwardAchievements } from './gamification.service.js';

export const ALLOWED_REACTIONS = [
  '🔥',
  '😮',
  '🚀',
  '❤️',
  '👏',
  '🏏',
  '😱',
  '💯',
  '🎉',
] as const;

export const REACTION_LABELS: Record<string, string> = {
  '🔥': 'Boundary!',
  '😮': 'Wicket!',
  '🚀': 'Six!',
  '❤️': 'Great Shot!',
  '👏': 'Brilliant Bowling!',
  '🏏': 'Classic!',
  '😱': 'Close Call!',
  '💯': 'Century!',
  '🎉': 'Celebration!',
};

export type ReactionEmoji = (typeof ALLOWED_REACTIONS)[number];

export function resetFanZoneReactions(_matchId?: string): void {
  // Reactions are now persisted in PostgreSQL FanReaction table.
}

async function getPersistedReactionCounts(matchId: string) {
  const grouped = await prisma.fanReaction.groupBy({
    by: ['reactionType'],
    where: { matchId },
    _count: { id: true },
  });

  const counts: Record<string, number> = {};
  for (const emoji of ALLOWED_REACTIONS) counts[emoji] = 0;
  for (const g of grouped) {
    counts[g.reactionType] = g._count.id;
  }

  const trending = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([emoji, count]) => ({
      emoji,
      label: REACTION_LABELS[emoji] ?? 'Fan Reaction',
      count,
    }));

  return { counts, trending };
}

export async function getFanZoneSummary(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const [totalMessages, groupedByUser, recentBalls, reactionStats, recentChatUsers] =
    await Promise.all([
      prisma.chatMessage.count({ where: { matchId } }),
      prisma.chatMessage.groupBy({
        by: ['userId'],
        where: { matchId },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 5,
      }),
      prisma.ball.findMany({
        where: { matchId, innings: match.currentInnings },
        orderBy: { seq: 'desc' },
        take: 6,
      }),
      getPersistedReactionCounts(matchId),
      prisma.chatMessage.findMany({
        where: { matchId },
        distinct: ['userId'],
        select: { userId: true },
        take: 25,
      }),
    ]);

  const userIds = groupedByUser.map((g) => g.userId);
  const users =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, role: true, avatarUrl: true, fanLevel: true },
        })
      : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const topContributors = groupedByUser
    .map((g) => {
      const user = userMap.get(g.userId);
      if (!user) return null;
      return {
        userId: user.id,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatarUrl,
        fanLevel: user.fanLevel,
        messageCount: g._count.id,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return {
    matchId,
    activeFans: getActiveConnectionCount(matchId),
    activeParticipants: recentChatUsers.length,
    totalMessages,
    topContributors,
    reactions: reactionStats.counts,
    trendingReactions: reactionStats.trending,
    match: {
      id: match.id,
      name: match.name,
      status: match.status,
      currentInnings: match.currentInnings,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      currentScore: match.currentScore,
      wickets: match.wickets,
      overs: formatOvers(match.legalBalls),
      lastSixBalls: recentBalls.reverse(),
    },
  };
}

export async function sendFanReaction(
  matchId: string,
  emoji: string,
  _actorKey: string,
  userName?: string,
  userId?: string,
  ballSeq?: number
) {
  if (!ALLOWED_REACTIONS.includes(emoji as ReactionEmoji)) {
    throw new AppError(400, 'Unsupported reaction emoji.', 'INVALID_REACTION');
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, lastSeq: true },
  });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const saved = await prisma.fanReaction.create({
    data: {
      matchId,
      userId: userId ?? null,
      ballSeq: ballSeq ?? match.lastSeq,
      reactionType: emoji,
    },
  });

  if (userId) {
    void awardXp(userId, 2)
      .then(() => checkAndAwardAchievements(userId, matchId))
      .catch(() => undefined);
  }

  const { counts, trending } = await getPersistedReactionCounts(matchId);

  const payload = {
    id: saved.id,
    matchId,
    emoji,
    label: REACTION_LABELS[emoji] ?? 'Fan Reaction',
    ballSeq: saved.ballSeq,
    userName: userName || 'Fan',
    counts,
    trendingReactions: trending,
    createdAt: saved.createdAt.toISOString(),
  };

  broadcastEvent(matchId, 'fan_reaction', payload);
  return payload;
}

export async function listChatMessages(matchId: string, limit = 50) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const messages = await prisma.chatMessage.findMany({
    where: {
      matchId,
      user: { email: { not: 'ai@krikbuzz.live' } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          fanLevel: true,
        },
      },
    },
  });

  return messages.reverse().map((msg) => ({
    id: msg.id,
    matchId: msg.matchId,
    text: msg.text,
    createdAt: msg.createdAt,
    user: msg.user,
  }));
}

export async function postChatMessage(
  matchId: string,
  userId: string,
  text: string
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  // Run moderation before persisting; rejected messages return HTTP 422 and are never saved.
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    throw new AppError(
      422,
      moderation.reason || 'Message was blocked by moderation policy.',
      'MODERATION_REJECTED'
    );
  }

  const saved = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      text,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          fanLevel: true,
        },
      },
    },
  });

  void awardXp(userId, 5)
    .then(() => checkAndAwardAchievements(userId, matchId))
    .catch(() => undefined);

  const formatted = {
    id: saved.id,
    matchId: saved.matchId,
    text: saved.text,
    createdAt: saved.createdAt,
    user: saved.user,
  };

  broadcastEvent(matchId, 'chat_message', formatted);

  return formatted;
}
