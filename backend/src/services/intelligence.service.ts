import type { Ball, Match } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  getBucketForRuns,
  type PredictionBucket,
} from '../utils/cricket.js';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Transparent statistical win-probability estimator.
 * Uses resource-based logic (overs remaining, wickets in hand, run rate vs par / target RRR,
 * and recent 12-ball momentum). Always flagged `isEstimated: true`.
 */
export function calculateWinProbabilityFromState(params: {
  teamA: string;
  teamB: string;
  battingTeam: string;
  currentInnings: number;
  status: string;
  score: number;
  wickets: number;
  legalBalls: number;
  totalOvers: number;
  targetScore: number | null;
  recentRunsLast12?: number;
  recentWicketsLast12?: number;
}) {
  const maxBalls = params.totalOvers * 6;
  const ballsRemaining = Math.max(0, maxBalls - params.legalBalls);
  const wicketsRemaining = Math.max(0, 10 - params.wickets);
  const oversPlayed = params.legalBalls / 6;
  const currentRunRate = calculateRunRate(params.score, params.legalBalls);
  const rrr = calculateRequiredRunRate(
    params.targetScore,
    params.score,
    params.legalBalls,
    params.totalOvers
  );

  // If match has finished, probability is deterministic from the outcome.
  if (params.status === 'COMPLETED' && params.targetScore !== null) {
    const battingWon = params.score >= params.targetScore;
    const battingProb = battingWon ? 100 : params.score === params.targetScore - 1 ? 50 : 0;
    const teamAProb = params.battingTeam === params.teamA ? battingProb : 100 - battingProb;
    return {
      teamAProbability: teamAProb,
      teamBProbability: 100 - teamAProb,
      battingProbability: battingProb,
      situation: battingWon
        ? `${params.battingTeam} won the chase.`
        : params.score === params.targetScore - 1
          ? 'Match tied!'
          : `${params.battingTeam} fell short of the target.`,
      explanation: 'Final match result recorded from PostgreSQL scoreboard state.',
      requiredRunRate: rrr,
      remainingWickets: wicketsRemaining,
      remainingOvers: formatOvers(ballsRemaining),
    };
  }

  let battingLogit = 0;
  let situation = '';
  let explanation = '';

  const recentRuns = params.recentRunsLast12 ?? Math.round(currentRunRate * 2);
  const recentWickets = params.recentWicketsLast12 ?? 0;
  const momentumZ = (recentRuns - 16) / 10 - recentWickets * 0.45;

  if (params.currentInnings === 1) {
    // Compare projected score against typical T20 par score (165 for 20 overs, scaled).
    const parScore = params.totalOvers * 8.25;
    const resourceFactor = (ballsRemaining / Math.max(1, maxBalls)) * (0.45 + 0.55 * (wicketsRemaining / 10));
    const expectedRate = 7.4 + (wicketsRemaining / 10) * 1.9 + (oversPlayed > 12 ? 1.0 : 0);
    const projectedScore = params.score + (ballsRemaining / 6) * expectedRate * (0.65 + 0.35 * (wicketsRemaining / 10));
    const scoreDiff = projectedScore - parScore;

    battingLogit = scoreDiff / 24 + (resourceFactor - 0.5) * 0.35 + momentumZ * 0.22;
    situation = `${params.battingTeam} setting a total — projected ~${Math.round(projectedScore)} vs par ${Math.round(parScore)}.`;
    explanation =
      scoreDiff >= 12
        ? `${params.battingTeam} are ahead of the par scoring rate with ${wicketsRemaining} wickets in hand.`
        : scoreDiff <= -12
          ? `Early pressure or wickets have pushed ${params.battingTeam}'s projection below the par total.`
          : `Finely balanced first innings right around the par score curve.`;
  } else {
    const target = params.targetScore ?? 165;
    const runsNeeded = Math.max(0, target - params.score);

    if (runsNeeded <= 0) {
      battingLogit = 10;
    } else if (ballsRemaining === 0 || wicketsRemaining === 0) {
      battingLogit = -10;
    } else {
      const reqRate = rrr ?? (runsNeeded / (ballsRemaining / 6));
      const rateDiff = (currentRunRate > 0 ? currentRunRate : 7.5) - reqRate;
      const comfortScore = 8.8 - reqRate; // Above 8.8 RPO gets exponentially harder.
      const wicketBuffer = (wicketsRemaining - 4) * 0.42;
      const ballsPressure = ballsRemaining <= 24 ? (runsNeeded / Math.max(1, ballsRemaining) > 1.8 ? -0.9 : 0.35) : 0;

      battingLogit = comfortScore * 0.55 + rateDiff * 0.14 + wicketBuffer + momentumZ * 0.3 + ballsPressure;
    }

    situation = `Need ${runsNeeded} runs in ${formatOvers(ballsRemaining)} overs (${ballsRemaining} balls) with ${wicketsRemaining} wickets left.`;
    if (rrr !== null && rrr <= 7.5 && wicketsRemaining >= 5) {
      explanation = `${params.battingTeam} hold the upper hand with a manageable required rate of ${rrr.toFixed(2)} and ${wicketsRemaining} wickets in hand.`;
    } else if (rrr !== null && rrr >= 11.5) {
      explanation = `Steep required rate (${rrr.toFixed(2)}) puts strong bowling pressure on ${params.battingTeam}.`;
    } else if (recentWickets >= 2) {
      explanation = `Recent wickets (${recentWickets} in the last 12 balls) swung momentum toward the bowling side.`;
    } else {
      explanation = `Tight chase at ${rrr ? rrr.toFixed(2) : '0.00'} required run rate; the next two overs are pivotal.`;
    }
  }

  const battingProb = Math.round(clamp(sigmoid(battingLogit) * 100, 4, 96));
  const teamAProb = params.battingTeam === params.teamA ? battingProb : 100 - battingProb;

  return {
    teamAProbability: teamAProb,
    teamBProbability: 100 - teamAProb,
    battingProbability: battingProb,
    situation,
    explanation,
    requiredRunRate: rrr,
    remainingWickets: wicketsRemaining,
    remainingOvers: formatOvers(ballsRemaining),
  };
}

function buildExpectedFinalScore(match: Match, balls: Ball[]) {
  const maxBalls = match.totalOvers * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legalBalls);
  const wicketsRemaining = Math.max(0, 10 - match.wickets);
  const currentRunRate = calculateRunRate(match.currentScore, match.legalBalls);

  if (match.status === 'COMPLETED') {
    return {
      predicted: match.currentScore,
      low: match.currentScore,
      high: match.currentScore,
      currentScore: match.currentScore,
      overs: formatOvers(match.legalBalls),
    };
  }

  const recentBalls = balls.filter((b) => b.innings === match.currentInnings).slice(-18);
  const recentRuns = recentBalls.reduce((s, b) => s + b.runs + b.extras, 0);
  const recentLegal = recentBalls.filter((b) => b.isLegal).length;
  const recentRate = recentLegal > 0 ? (recentRuns / recentLegal) * 6 : currentRunRate;

  const baseRate = currentRunRate > 0 ? currentRunRate * 0.55 + recentRate * 0.45 : 7.8;
  const wicketMultiplier = clamp(0.45 + wicketsRemaining * 0.068, 0.4, 1.12);
  const phaseAcceleration = match.legalBalls >= 84 ? 1.14 : match.legalBalls >= 36 ? 1.05 : 1.0;

  const projectedRemainingRuns = Math.round((ballsRemaining / 6) * baseRate * wicketMultiplier * phaseAcceleration);
  const predicted = Math.round(match.currentScore + Math.max(0, projectedRemainingRuns));
  const uncertainty = Math.max(6, Math.round((ballsRemaining / 120) * 26));

  return {
    predicted,
    low: Math.max(match.currentScore, predicted - uncertainty),
    high: predicted + uncertainty,
    currentScore: match.currentScore,
    overs: formatOvers(match.legalBalls),
  };
}

function buildNextOverPrediction(match: Match, balls: Ball[]) {
  const inningsBalls = balls.filter((b) => b.innings === match.currentInnings);
  const currentOverIndex = Math.floor(match.legalBalls / 6);
  const targetOver = Math.min(match.totalOvers - 1, currentOverIndex + (match.legalBalls % 6 === 0 ? 0 : 1));
  const currentRunRate = calculateRunRate(match.currentScore, match.legalBalls);

  const recent18 = inningsBalls.slice(-18);
  const recentRuns = recent18.reduce((s, b) => s + b.runs + b.extras, 0);
  const recentLegal = recent18.filter((b) => b.isLegal).length;
  const recentRpo = recentLegal > 0 ? (recentRuns / recentLegal) * 6 : currentRunRate || 8.0;
  const wicketsLostRecent = recent18.filter((b) => b.isWicket).length;

  let phaseAdjust = 0;
  if (targetOver < 6) phaseAdjust = 0.6;
  else if (targetOver >= Math.max(6, match.totalOvers - 4)) phaseAdjust = 2.1;

  const rawExpected = recentRpo * 0.6 + (currentRunRate || 8.0) * 0.4 + phaseAdjust - wicketsLostRecent * 1.1;
  const expectedRuns = Math.round(clamp(rawExpected, 4, 16));
  const low = Math.max(0, expectedRuns - 3);
  const high = expectedRuns + 3;
  const confidence = Math.round(clamp(54 + Math.min(20, inningsBalls.length * 0.6) - wicketsLostRecent * 6, 48, 82));

  return {
    over: targetOver,
    expectedRuns,
    low,
    high,
    confidence,
    bucket: getBucketForRuns(expectedRuns) as PredictionBucket,
  };
}

export async function getWinProbabilityReport(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  // Build delivery-by-delivery timeline (sampled cleanly by over end + latest delivery).
  const history: Array<{
    seq: number;
    innings: number;
    label: string;
    score: number;
    wickets: number;
    teamAProbability: number;
    teamBProbability: number;
  }> = [];

  let runningScore = 0;
  let runningWickets = 0;
  let runningLegal = 0;
  let lastInnings = 1;
  const windowRuns: Array<{ runs: number; isWicket: boolean }> = [];

  for (let i = 0; i < balls.length; i += 1) {
    const b = balls[i];
    if (b.innings !== lastInnings) {
      runningScore = 0;
      runningWickets = 0;
      runningLegal = 0;
      lastInnings = b.innings;
      windowRuns.length = 0;
    }

    runningScore += b.runs + b.extras;
    if (b.isWicket) runningWickets += 1;
    if (b.isLegal) runningLegal += 1;

    windowRuns.push({ runs: b.runs + b.extras, isWicket: b.isWicket });
    if (windowRuns.length > 12) windowRuns.shift();

    const isLastBallOfOver = b.isLegal && runningLegal % 6 === 0;
    const isLastOverall = i === balls.length - 1;
    const isWicketBall = b.isWicket;

    if (isLastBallOfOver || isLastOverall || isWicketBall) {
      const recentRunsLast12 = windowRuns.reduce((s, w) => s + w.runs, 0);
      const recentWicketsLast12 = windowRuns.filter((w) => w.isWicket).length;
      const point = calculateWinProbabilityFromState({
        teamA: match.teamA,
        teamB: match.teamB,
        battingTeam: b.innings === 1 ? match.teamA : match.teamB,
        currentInnings: b.innings,
        status: isLastOverall ? match.status : 'LIVE',
        score: runningScore,
        wickets: runningWickets,
        legalBalls: runningLegal,
        totalOvers: match.totalOvers,
        targetScore: b.innings === 2 ? match.targetScore : null,
        recentRunsLast12,
        recentWicketsLast12,
      });

      history.push({
        seq: b.seq,
        innings: b.innings,
        label: `I${b.innings} ${formatOvers(runningLegal)}`,
        score: runningScore,
        wickets: runningWickets,
        teamAProbability: point.teamAProbability,
        teamBProbability: point.teamBProbability,
      });
    }
  }

  const inningsBalls = balls.filter((b) => b.innings === match.currentInnings).slice(-12);
  const current = calculateWinProbabilityFromState({
    teamA: match.teamA,
    teamB: match.teamB,
    battingTeam: match.battingTeam,
    currentInnings: match.currentInnings,
    status: match.status,
    score: match.currentScore,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    totalOvers: match.totalOvers,
    targetScore: match.targetScore,
    recentRunsLast12: inningsBalls.reduce((s, b) => s + b.runs + b.extras, 0),
    recentWicketsLast12: inningsBalls.filter((b) => b.isWicket).length,
  });

  return {
    matchId: match.id,
    teamA: match.teamA,
    teamB: match.teamB,
    battingTeam: match.battingTeam,
    currentInnings: match.currentInnings,
    currentScore: match.currentScore,
    wickets: match.wickets,
    overs: formatOvers(match.legalBalls),
    runRate: calculateRunRate(match.currentScore, match.legalBalls),
    targetScore: match.targetScore,
    ...current,
    history: history.slice(-24),
    isEstimated: true,
    disclaimer: 'Estimated statistical prediction based on live match state — not a guaranteed outcome.',
    updatedAt: new Date().toISOString(),
  };
}

export async function getMatchPredictionAnalytics(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const inningsBalls = balls.filter((b) => b.innings === match.currentInnings);
  const last12 = inningsBalls.slice(-12);
  const last12Runs = last12.reduce((s, b) => s + b.runs + b.extras, 0);
  const last12Wickets = last12.filter((b) => b.isWicket).length;
  const last12Boundaries = last12.filter((b) => (b.runs === 4 || b.runs === 6) && b.extraType === 'NONE').length;

  const winProb = calculateWinProbabilityFromState({
    teamA: match.teamA,
    teamB: match.teamB,
    battingTeam: match.battingTeam,
    currentInnings: match.currentInnings,
    status: match.status,
    score: match.currentScore,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    totalOvers: match.totalOvers,
    targetScore: match.targetScore,
    recentRunsLast12: last12Runs,
    recentWicketsLast12: last12Wickets,
  });

  const expectedFinalScore = buildExpectedFinalScore(match, balls);
  const nextOverPrediction = buildNextOverPrediction(match, balls);

  const battingMomentum =
    last12Runs >= 22 || last12Boundaries >= 3
      ? 'High'
      : last12Runs >= 13
        ? 'Balanced'
        : 'Low';

  const bowlingPressure =
    last12Wickets >= 2 || last12Runs <= 10
      ? 'High'
      : last12Wickets === 1 || last12Runs <= 16
        ? 'Moderate'
        : 'Low';

  const crr = calculateRunRate(match.currentScore, match.legalBalls);
  const recentLegal = last12.filter((b) => b.isLegal).length;
  const recentRpo = recentLegal > 0 ? (last12Runs / recentLegal) * 6 : crr;

  const scoringTrend =
    recentRpo > crr + 1.2
      ? 'Accelerating'
      : recentRpo < crr - 1.2
        ? 'Slowing Down'
        : 'Steady';

  const factors: string[] = [];
  if (winProb.remainingWickets >= 7) {
    factors.push(`${match.battingTeam} have strong batting depth (${winProb.remainingWickets} wickets left).`);
  } else if (winProb.remainingWickets <= 4) {
    factors.push(`Lower order exposed with only ${winProb.remainingWickets} wickets remaining.`);
  }
  if (winProb.requiredRunRate !== null) {
    factors.push(`Required run rate sits at ${winProb.requiredRunRate.toFixed(2)} vs current rate ${crr.toFixed(2)}.`);
  } else {
    factors.push(`Current run rate is ${crr.toFixed(2)} projecting ~${expectedFinalScore.predicted} runs.`);
  }
  if (last12Wickets > 0) {
    factors.push(`${last12Wickets} wicket${last12Wickets === 1 ? '' : 's'} fell in the last 12 deliveries.`);
  }
  if (last12Boundaries > 0) {
    factors.push(`${last12Boundaries} boundar${last12Boundaries === 1 ? 'y' : 'ies'} struck in the last 12 balls.`);
  }

  const keySituations: string[] = [];
  const overNum = Math.floor(match.legalBalls / 6);
  if (overNum < 6) keySituations.push('Powerplay phase — fielding restrictions favor attacking strokes.');
  else if (overNum >= match.totalOvers - 5) keySituations.push('Death overs — high variance and big-hit probability.');
  else keySituations.push('Middle overs — strike rotation and wicket preservation decide the platform.');

  if (last12Wickets >= 2) keySituations.push('Bowling cluster active: wicket pressure has slowed boundary flow.');
  if (winProb.requiredRunRate !== null && match.targetScore !== null) {
    keySituations.push(`Chasing ${match.targetScore}: ${Math.max(0, match.targetScore - match.currentScore)} runs required.`);
  }

  return {
    matchId: match.id,
    innings: match.currentInnings,
    over: overNum,
    expectedFinalScore,
    nextOverPrediction,
    matchOutcome: {
      teamA: match.teamA,
      teamB: match.teamB,
      teamAProbability: winProb.teamAProbability,
      teamBProbability: winProb.teamBProbability,
      situation: winProb.situation,
      factors,
    },
    insights: {
      battingMomentum,
      bowlingPressure,
      scoringTrend,
      last12Runs,
      last12Wickets,
      last12Boundaries,
      keySituations,
    },
    isEstimated: true,
    disclaimer:
      'Transparent statistical estimates derived from live match state and recent deliveries — not guaranteed results.',
    updatedAt: new Date().toISOString(),
  };
}

/** Persist a MatchPredictionAnalytics snapshot for the given match over. */
export async function persistAnalyticsSnapshot(matchId: string): Promise<void> {
  const analytics = await getMatchPredictionAnalytics(matchId);
  await prisma.matchPredictionAnalytics.upsert({
    where: {
      matchId_innings_over: {
        matchId,
        innings: analytics.innings,
        over: analytics.over,
      },
    },
    update: {
      predictedScore: analytics.expectedFinalScore.predicted,
      teamAProbability: analytics.matchOutcome.teamAProbability,
      teamBProbability: analytics.matchOutcome.teamBProbability,
    },
    create: {
      matchId,
      innings: analytics.innings,
      over: analytics.over,
      predictedScore: analytics.expectedFinalScore.predicted,
      teamAProbability: analytics.matchOutcome.teamAProbability,
      teamBProbability: analytics.matchOutcome.teamBProbability,
    },
  });
}

