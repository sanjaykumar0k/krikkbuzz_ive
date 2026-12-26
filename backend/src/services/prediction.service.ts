import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  PREDICTION_BUCKETS,
  getBucketForRuns,
  getCurrentOverIndex,
  scorePredictionBucket,
  type PredictionBucket,
} from '../utils/cricket.js';
import { broadcastEvent } from '../websocket/index.js';
import { awardXp, checkAndAwardAchievements } from './gamification.service.js';
import type { CreatePredictionInput } from '../validators/prediction.validator.js';

export interface BucketDistribution {
  bucket: PredictionBucket;
  count: number;
  percentage: number;
}

export interface CompletedOverSummary {
  innings: number;
  over: number;
  label: string;
  runs: number;
  wickets: number;
  boundaries: number;
  bucket: PredictionBucket;
}

export interface UserPredictionStats {
  totalPoints: number;
  totalPredictions: number;
  scoredCount: number;
  pendingCount: number;
  exactCount: number;
  adjacentCount: number;
  missedCount: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  tier: 'Rookie' | 'Analyst' | 'Tactician' | 'Oracle';
  rank: number | null;
  totalPlayers: number;
}

export interface EnrichedPrediction {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number | null;
  isCorrect: boolean | null;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  scoredAt: Date | null;
  createdAt: Date;
}

function getTierForStats(
  totalPoints: number,
  exactCount: number
): UserPredictionStats['tier'] {
  if (totalPoints >= 60 || exactCount >= 5) return 'Oracle';
  if (totalPoints >= 30 || exactCount >= 3) return 'Tactician';
  if (totalPoints >= 10 || exactCount >= 1) return 'Analyst';
  return 'Rookie';
}

function computeStreaks(
  scoredPredictions: Array<{ innings: number; over: number; points: number | null; isCorrect: boolean | null }>
): { currentStreak: number; bestStreak: number } {
  const chronological = [...scoredPredictions].sort((a, b) =>
    a.innings !== b.innings ? a.innings - b.innings : a.over - b.over
  );

  let bestStreak = 0;
  let running = 0;
  for (const pred of chronological) {
    if (pred.points !== null && pred.points > 0) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (pred.points !== null) {
      running = 0;
    }
  }

  return { currentStreak: running, bestStreak };
}

function buildBucketDistribution(
  counts: Record<PredictionBucket, number>
): { distribution: BucketDistribution[]; total: number } {
  const total =
    counts['0-5'] + counts['6-10'] + counts['11+'];

  const distribution: BucketDistribution[] = PREDICTION_BUCKETS.map((bucket) => ({
    bucket,
    count: counts[bucket],
    percentage: total > 0 ? Math.round((counts[bucket] / total) * 100) : 0,
  }));

  return { distribution, total };
}

export async function getCrowdConsensusForOver(
  matchId: string,
  innings: number,
  over: number
) {
  const rows = await prisma.prediction.findMany({
    where: { matchId, innings, over },
    select: { bucket: true },
  });

  const counts: Record<PredictionBucket, number> = {
    '0-5': 0,
    '6-10': 0,
    '11+': 0,
  };

  for (const row of rows) {
    const b = row.bucket as PredictionBucket;
    if (b in counts) counts[b] += 1;
  }

  const { distribution, total } = buildBucketDistribution(counts);
  return { matchId, innings, over, totalVotes: total, distribution };
}

export async function createPrediction(
  matchId: string,
  userId: string,
  input: CreatePredictionInput
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  if (match.status === 'COMPLETED') {
    throw new AppError(
      400,
      'Match has already completed. Predictions are closed.',
      'PREDICTION_LOCKED'
    );
  }

  if (input.over >= match.totalOvers) {
    throw new AppError(
      400,
      `Over ${input.over} exceeds match length of ${match.totalOvers} overs.`,
      'INVALID_OVER'
    );
  }

  // Predictions for past innings are locked.
  if (input.innings < match.currentInnings) {
    throw new AppError(
      409,
      'Predictions for a completed innings are locked.',
      'PREDICTION_LOCKED'
    );
  }

  // In the current innings, an over locks as soon as its first ball has been bowled.
  if (input.innings === match.currentInnings) {
    const currentOverIndex = getCurrentOverIndex(match.legalBalls);
    const ballsInCurrentOver = match.legalBalls % 6;

    const existingBallInOver = await prisma.ball.findFirst({
      where: {
        matchId,
        innings: input.innings,
        over: input.over,
      },
      select: { id: true },
    });

    const isOverStartedOrFinished =
      input.over < currentOverIndex ||
      (input.over === currentOverIndex && ballsInCurrentOver > 0) ||
      Boolean(existingBallInOver);

    if (isOverStartedOrFinished) {
      throw new AppError(
        409,
        `Predictions for innings ${input.innings}, over ${input.over} are locked because the over has already started.`,
        'PREDICTION_LOCKED'
      );
    }
  }

  try {
    const prediction = await prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket,
      },
    });

    // Non-blocking XP + achievement check & crowd consensus broadcast.
    void awardXp(userId, 10)
      .then(() => checkAndAwardAchievements(userId, matchId))
      .catch(() => undefined);

    void getCrowdConsensusForOver(matchId, input.innings, input.over)
      .then((consensus) => {
        broadcastEvent(matchId, 'prediction_consensus', consensus);
      })
      .catch(() => undefined);

    return prediction;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new AppError(
        409,
        'You have already submitted a prediction for this over.',
        'DUPLICATE_PREDICTION'
      );
    }
    throw error;
  }
}

export async function getUserPredictions(matchId: string, userId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const [rawPredictions, allMatchBalls, allMatchPredictions] = await Promise.all([
    prisma.prediction.findMany({
      where: { matchId, userId },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    }),
    prisma.ball.findMany({
      where: { matchId },
      select: { innings: true, over: true, runs: true, extras: true },
    }),
    prisma.prediction.findMany({
      where: { matchId },
      select: { userId: true, points: true, isCorrect: true },
    }),
  ]);

  const runsByOverKey = new Map<string, number>();
  for (const b of allMatchBalls) {
    const key = `${b.innings}-${b.over}`;
    runsByOverKey.set(key, (runsByOverKey.get(key) ?? 0) + b.runs + b.extras);
  }

  const predictions: EnrichedPrediction[] = rawPredictions.map((pred) => {
    const actualRuns =
      pred.points !== null
        ? runsByOverKey.get(`${pred.innings}-${pred.over}`) ?? null
        : null;
    return {
      id: pred.id,
      userId: pred.userId,
      matchId: pred.matchId,
      innings: pred.innings,
      over: pred.over,
      bucket: pred.bucket as PredictionBucket,
      points: pred.points,
      isCorrect: pred.isCorrect,
      actualRuns,
      actualBucket: actualRuns !== null ? getBucketForRuns(actualRuns) : null,
      scoredAt: pred.scoredAt,
      createdAt: pred.createdAt,
    };
  });

  const scored = predictions.filter((p) => p.points !== null);
  const exactCount = scored.filter((p) => p.isCorrect === true).length;
  const adjacentCount = scored.filter(
    (p) => p.isCorrect === false && (p.points ?? 0) > 0
  ).length;
  const missedCount = scored.filter((p) => p.points === 0).length;
  const totalPoints = scored.reduce((sum, p) => sum + (p.points ?? 0), 0);
  const { currentStreak, bestStreak } = computeStreaks(scored);

  // Compute user's live rank across all players in this match.
  const playerMap = new Map<string, { points: number; correct: number }>();
  for (const p of allMatchPredictions) {
    const entry = playerMap.get(p.userId) ?? { points: 0, correct: 0 };
    if (p.points !== null) {
      entry.points += p.points;
      if (p.isCorrect) entry.correct += 1;
    }
    playerMap.set(p.userId, entry);
  }
  const rankedUsers = Array.from(playerMap.entries()).sort((a, b) => {
    if (b[1].points !== a[1].points) return b[1].points - a[1].points;
    return b[1].correct - a[1].correct;
  });
  const rankIdx = rankedUsers.findIndex(([id]) => id === userId);

  const stats: UserPredictionStats = {
    totalPoints,
    totalPredictions: predictions.length,
    scoredCount: scored.length,
    pendingCount: predictions.length - scored.length,
    exactCount,
    adjacentCount,
    missedCount,
    accuracy:
      scored.length > 0
        ? Number(((exactCount / scored.length) * 100).toFixed(1))
        : 0,
    currentStreak,
    bestStreak,
    tier: getTierForStats(totalPoints, exactCount),
    rank: rankIdx >= 0 ? rankIdx + 1 : null,
    totalPlayers: rankedUsers.length,
  };

  return { predictions, totalPoints, stats };
}

export async function getPredictionInsights(matchId: string, userId?: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const ballsInCurrentOver = match.legalBalls % 6;
  const currentOverIndex = getCurrentOverIndex(match.legalBalls);
  const nextOpenOver = Math.min(
    match.totalOvers - 1,
    ballsInCurrentOver === 0 ? currentOverIndex : currentOverIndex + 1
  );

  // Determine match phase for T20/limited-overs context.
  const phase =
    nextOpenOver < 6
      ? 'Powerplay'
      : nextOpenOver >= Math.max(6, match.totalOvers - 5)
        ? 'Death Overs'
        : 'Middle Overs';

  const upcomingOvers =
    match.status === 'COMPLETED'
      ? []
      : [0, 1, 2]
          .map((offset) => nextOpenOver + offset)
          .filter((over) => over < match.totalOvers);

  const [inningsBalls, consensus] = await Promise.all([
    prisma.ball.findMany({
      where: { matchId, innings: match.currentInnings },
      orderBy: { seq: 'asc' },
    }),
    getCrowdConsensusForOver(matchId, match.currentInnings, nextOpenOver),
  ]);

  // Aggregate completed overs for trend chart + real bucket distribution.
  const overAgg = new Map<
    number,
    { runs: number; wickets: number; boundaries: number; legalBalls: number }
  >();
  for (const ball of inningsBalls) {
    const entry = overAgg.get(ball.over) ?? {
      runs: 0,
      wickets: 0,
      boundaries: 0,
      legalBalls: 0,
    };
    entry.runs += ball.runs + ball.extras;
    if (ball.isWicket) entry.wickets += 1;
    if ((ball.runs === 4 || ball.runs === 6) && ball.extraType === 'NONE') {
      entry.boundaries += 1;
    }
    if (ball.isLegal) entry.legalBalls += 1;
    overAgg.set(ball.over, entry);
  }

  const completedOvers: CompletedOverSummary[] = [];
  const histCounts: Record<PredictionBucket, number> = {
    '0-5': 0,
    '6-10': 0,
    '11+': 0,
  };

  for (const [overNum, data] of Array.from(overAgg.entries()).sort((a, b) => a[0] - b[0])) {
    // Only count completed overs (6 legal balls) for trend accuracy.
    if (data.legalBalls >= 6) {
      const bucket = getBucketForRuns(data.runs);
      histCounts[bucket] += 1;
      completedOvers.push({
        innings: match.currentInnings,
        over: overNum,
        label: `Ov ${overNum + 1}`,
        runs: data.runs,
        wickets: data.wickets,
        boundaries: data.boundaries,
        bucket,
      });
    }
  }

  const averageRunsPerOver =
    completedOvers.length > 0
      ? Number(
          (
            completedOvers.reduce((sum, o) => sum + o.runs, 0) /
            completedOvers.length
          ).toFixed(1)
        )
      : 0;

  const { distribution: historicalDistribution } =
    buildBucketDistribution(histCounts);

  const userSummary = userId
    ? await getUserPredictions(matchId, userId)
    : null;

  return {
    matchId,
    innings: match.currentInnings,
    status: match.status,
    phase,
    ballsInCurrentOver,
    ballsUntilNextOver: ballsInCurrentOver === 0 ? 0 : 6 - ballsInCurrentOver,
    nextOpenOver,
    upcomingOvers,
    averageRunsPerOver,
    recentOvers: completedOvers.slice(-8),
    historicalDistribution,
    consensus,
    userStats: userSummary?.stats ?? null,
    userPredictions: userSummary?.predictions ?? [],
  };
}

/** Score all unscored predictions for a completed over and notify listeners. */
export async function scorePredictionsForOver(
  matchId: string,
  innings: number,
  over: number
): Promise<number> {
  const balls = await prisma.ball.findMany({
    where: { matchId, innings, over },
    select: { runs: true, extras: true },
  });

  if (balls.length === 0) return 0;

  const actualRuns = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const actualBucket = getBucketForRuns(actualRuns);

  const pendingPredictions = await prisma.prediction.findMany({
    where: {
      matchId,
      innings,
      over,
      points: null,
    },
  });

  if (pendingPredictions.length === 0) return 0;

  const now = new Date();
  const results: Array<{ userId: string; points: number; isCorrect: boolean }> = [];

  await prisma.$transaction(
    pendingPredictions.map((prediction) => {
      const { points, isCorrect } = scorePredictionBucket(
        prediction.bucket as PredictionBucket,
        actualRuns
      );
      results.push({ userId: prediction.userId, points, isCorrect });
      return prisma.prediction.update({
        where: { id: prediction.id },
        data: {
          points,
          isCorrect,
          scoredAt: now,
        },
      });
    })
  );

  broadcastEvent(matchId, 'predictions_scored', {
    matchId,
    innings,
    over,
    actualRuns,
    actualBucket,
    results,
  });

  // Award separate Fan XP based on prediction accuracy and check badges.
  for (const res of results) {
    const xpGain = res.isCorrect ? 25 : res.points > 0 ? 10 : 0;
    void (xpGain > 0 ? awardXp(res.userId, xpGain) : Promise.resolve(null))
      .then(() => checkAndAwardAchievements(res.userId, matchId))
      .catch(() => undefined);
  }

  return pendingPredictions.length;
}
