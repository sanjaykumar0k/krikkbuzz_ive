export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

/** Format legal balls into standard cricket over notation (e.g. 12 -> "2.0", 14 -> "2.2"). */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, legalBalls);
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

/** Return the 0-indexed over number currently in progress (or next to be bowled when legalBalls % 6 === 0). */
export function getCurrentOverIndex(legalBalls: number): number {
  return Math.floor(Math.max(0, legalBalls) / 6);
}

/** Calculate current run rate rounded to 2 decimal places. */
export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

/** Calculate required run rate for second-innings chase. Returns null when not chasing. */
export function calculateRequiredRunRate(
  targetScore: number | null,
  currentScore: number,
  legalBalls: number,
  totalOvers: number
): number | null {
  if (targetScore === null) return null;
  const remainingRuns = Math.max(0, targetScore - currentScore);
  const remainingBalls = Math.max(0, totalOvers * 6 - legalBalls);
  if (remainingRuns === 0) return 0;
  if (remainingBalls <= 0) return null;
  return Number(((remainingRuns * 6) / remainingBalls).toFixed(2));
}

/** Map total runs scored in an over to its prediction bucket. */
export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/** Score a prediction bucket against actual runs in the over (10 exact, 3 adjacent, 0 otherwise). */
export function scorePredictionBucket(
  predicted: PredictionBucket,
  actualRuns: number
): { points: number; isCorrect: boolean } {
  const actualBucket = getBucketForRuns(actualRuns);
  if (predicted === actualBucket) {
    return { points: 10, isCorrect: true };
  }
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (Math.abs(predictedIdx - actualIdx) === 1) {
    return { points: 3, isCorrect: false };
  }
  return { points: 0, isCorrect: false };
}

