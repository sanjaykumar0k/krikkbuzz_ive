import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export async function getMatchLeaderboard(
  matchId: string
): Promise<LeaderboardEntry[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const predictions = await prisma.prediction.findMany({
    where: { matchId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  const statsMap = new Map<
    string,
    {
      userId: string;
      username: string;
      totalPoints: number;
      correctPredictions: number;
      totalPredictions: number;
      scoredPredictions: number;
    }
  >();

  for (const pred of predictions) {
    const existing = statsMap.get(pred.userId) ?? {
      userId: pred.userId,
      username: pred.user.name,
      totalPoints: 0,
      correctPredictions: 0,
      totalPredictions: 0,
      scoredPredictions: 0,
    };

    existing.totalPredictions += 1;
    if (pred.points !== null) {
      existing.scoredPredictions += 1;
      existing.totalPoints += pred.points;
      if (pred.isCorrect) {
        existing.correctPredictions += 1;
      }
    }

    statsMap.set(pred.userId, existing);
  }

  const sorted = Array.from(statsMap.values())
    .map((entry) => ({
      userId: entry.userId,
      username: entry.username,
      totalPoints: entry.totalPoints,
      correctPredictions: entry.correctPredictions,
      totalPredictions: entry.totalPredictions,
      accuracy:
        entry.scoredPredictions > 0
          ? Number(
              ((entry.correctPredictions / entry.scoredPredictions) * 100).toFixed(1)
            )
          : 0,
    }))
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.correctPredictions !== a.correctPredictions) {
        return b.correctPredictions - a.correctPredictions;
      }
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return a.username.localeCompare(b.username);
    });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}

