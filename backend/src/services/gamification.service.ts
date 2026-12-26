import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { broadcastEvent } from '../websocket/index.js';

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  requiredCondition: string;
  xpReward: number;
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'six-hunter',
    name: 'Six Hunter',
    description: 'React with a rocket or join live excitement during a match with sixes.',
    icon: '🚀',
    requiredCondition: 'Send 1+ reaction or 3+ messages while active in a live match',
    xpReward: 40,
  },
  {
    id: 'boundary-master',
    name: 'Boundary Master',
    description: 'Drop 5 or more live reactions cheering boundaries and big moments.',
    icon: '🔥',
    requiredCondition: 'Send at least 5 fan reactions',
    xpReward: 50,
  },
  {
    id: 'prediction-master',
    name: 'Prediction Master',
    description: 'Nail at least 2 exact over run-bucket predictions.',
    icon: '🎯',
    requiredCondition: 'Score 2 exact prediction hits',
    xpReward: 100,
  },
  {
    id: 'cricket-expert',
    name: 'Cricket Expert',
    description: 'Submit 5 or more match predictions across overs.',
    icon: '🧠',
    requiredCondition: 'Submit at least 5 total predictions',
    xpReward: 75,
  },
  {
    id: 'match-champion',
    name: 'Match Champion',
    description: 'Earn 20+ total prediction points in a match.',
    icon: '🏆',
    requiredCondition: 'Accumulate 20+ prediction points',
    xpReward: 120,
  },
  {
    id: 'super-fan',
    name: 'Super Fan',
    description: 'Send 5 or more approved messages in Fan Zone live chat.',
    icon: '💬',
    requiredCondition: 'Post 5 approved Fan Chat messages',
    xpReward: 60,
  },
  {
    id: 'consistent-predictor',
    name: 'Consistent Predictor',
    description: 'Earn points (exact or adjacent) in 3+ scored predictions.',
    icon: '📈',
    requiredCondition: 'Score points on at least 3 predictions',
    xpReward: 80,
  },
];

export function calculateFanLevel(xpPoints: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, xpPoints);
  const level = Math.floor(safeXp / 100) + 1;
  const currentLevelXp = safeXp % 100;
  const nextLevelXp = 100;
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPercent: Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100)),
  };
}

export async function ensureAchievementsSeeded(): Promise<void> {
  for (const def of ACHIEVEMENT_DEFINITIONS) {
    await prisma.achievement.upsert({
      where: { id: def.id },
      update: {
        name: def.name,
        description: def.description,
        icon: def.icon,
        requiredCondition: def.requiredCondition,
        xpReward: def.xpReward,
      },
      create: def,
    });
  }
}

export async function awardXp(userId: string, amount: number) {
  if (amount <= 0) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, xpPoints: true },
  });
  if (!user) return null;

  const newXp = user.xpPoints + amount;
  const { level } = calculateFanLevel(newXp);

  return prisma.user.update({
    where: { id: userId },
    data: { xpPoints: newXp, fanLevel: level },
    select: { id: true, name: true, xpPoints: true, fanLevel: true },
  });
}

/**
 * Evaluate all 7 achievement badge conditions against real PostgreSQL activity
 * and award any newly earned badges without duplicates.
 */
export async function checkAndAwardAchievements(
  userId: string,
  matchId?: string
) {
  await ensureAchievementsSeeded();

  const [user, existingAwards, predictions, chatCount, reactionCount, pollVotesCount] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, xpPoints: true },
      }),
      prisma.userAchievement.findMany({
        where: { userId },
        select: { achievementId: true },
      }),
      prisma.prediction.findMany({
        where: { userId },
        select: { points: true, isCorrect: true },
      }),
      prisma.chatMessage.count({ where: { userId } }),
      prisma.fanReaction.count({ where: { userId } }),
      prisma.fanPollVote.count({ where: { userId } }),
    ]);

  if (!user) return [];

  const owned = new Set(existingAwards.map((a) => a.achievementId));
  const totalPredictions = predictions.length;
  const exactHits = predictions.filter((p) => p.isCorrect === true).length;
  const pointHits = predictions.filter((p) => (p.points ?? 0) > 0).length;
  const totalPredictionPoints = predictions.reduce((s, p) => s + (p.points ?? 0), 0);

  const checks: Record<string, boolean> = {
    'six-hunter': reactionCount >= 1 || chatCount >= 3 || pollVotesCount >= 1,
    'boundary-master': reactionCount >= 5,
    'prediction-master': exactHits >= 2,
    'cricket-expert': totalPredictions >= 5,
    'match-champion': totalPredictionPoints >= 20,
    'super-fan': chatCount >= 5,
    'consistent-predictor': pointHits >= 3,
  };

  const newlyUnlocked: Array<{
    achievementId: string;
    name: string;
    icon: string;
    description: string;
    xpReward: number;
  }> = [];

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (owned.has(def.id) || !checks[def.id]) continue;

    try {
      await prisma.userAchievement.create({
        data: {
          userId,
          achievementId: def.id,
        },
      });
      await awardXp(userId, def.xpReward);
      newlyUnlocked.push({
        achievementId: def.id,
        name: def.name,
        icon: def.icon,
        description: def.description,
        xpReward: def.xpReward,
      });

      if (matchId) {
        broadcastEvent(matchId, 'achievement_unlocked', {
          userId,
          username: user.name,
          achievement: {
            id: def.id,
            name: def.name,
            icon: def.icon,
            description: def.description,
            xpReward: def.xpReward,
          },
          awardedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        continue;
      }
      throw err;
    }
  }

  return newlyUnlocked;
}

export async function getUserGamification(userId: string) {
  await ensureAchievementsSeeded();

  const [user, achievements, earned, predictions, chatCount, reactionCount, pollVotesCount] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, xpPoints: true, fanLevel: true },
      }),
      prisma.achievement.findMany({ orderBy: { xpReward: 'asc' } }),
      prisma.userAchievement.findMany({
        where: { userId },
        include: { achievement: true },
        orderBy: { awardedAt: 'desc' },
      }),
      prisma.prediction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          matchId: true,
          innings: true,
          over: true,
          bucket: true,
          points: true,
          isCorrect: true,
          createdAt: true,
        },
      }),
      prisma.chatMessage.count({ where: { userId } }),
      prisma.fanReaction.count({ where: { userId } }),
      prisma.fanPollVote.count({ where: { userId } }),
    ]);

  if (!user) return null;

  const levelInfo = calculateFanLevel(user.xpPoints);
  const earnedMap = new Map(earned.map((e) => [e.achievementId, e.awardedAt]));

  const scored = predictions.filter((p) => p.points !== null);
  const correctPredictions = scored.filter((p) => p.isCorrect === true).length;
  const totalPredictionPoints = scored.reduce((s, p) => s + (p.points ?? 0), 0);

  return {
    xpPoints: user.xpPoints,
    fanLevel: levelInfo.level,
    currentLevelXp: levelInfo.currentLevelXp,
    nextLevelXp: levelInfo.nextLevelXp,
    progressPercent: levelInfo.progressPercent,
    predictionSummary: {
      totalPredictions: predictions.length,
      correctPredictions,
      totalPredictionPoints,
      successRate:
        scored.length > 0
          ? Number(((correctPredictions / scored.length) * 100).toFixed(1))
          : 0,
    },
    participation: {
      chatMessages: chatCount,
      reactions: reactionCount,
      pollVotes: pollVotesCount,
      recentPredictions: predictions.slice(0, 8),
    },
    badges: achievements.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      icon: a.icon,
      requiredCondition: a.requiredCondition,
      xpReward: a.xpReward,
      unlocked: earnedMap.has(a.id),
      awardedAt: earnedMap.get(a.id)?.toISOString() ?? null,
    })),
  };
}

