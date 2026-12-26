import { prisma } from '../config/prisma.js';
import { answerMatchQuestionWithAI } from '../ai/index.js';
import { AppError } from '../utils/appError.js';
import { calculateWinProbabilityFromState } from './intelligence.service.js';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
} from '../utils/cricket.js';

export interface VerifiedMatchStats {
  matchId: string;
  matchName: string;
  status: string;
  battingTeam: string;
  bowlingTeam: string;
  currentInnings: number;
  score: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
  requiredRunRate: number | null;
  targetScore: number | null;
  firstInningsScore: number | null;
  firstInningsWickets: number | null;
  firstInningsOvers: string | null;
  striker: string | null;
  nonStriker: string | null;
  currentBowler: string | null;
  partnership: {
    runs: number;
    balls: number;
    batters: string[];
  } | null;
  batsmanStats: Array<{
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
  }>;
  bowlerStats: Array<{
    name: string;
    runsConceded: number;
    wickets: number;
    legalBalls: number;
    overs: string;
  }>;
  totalBoundaries: number;
  totalFours: number;
  totalSixes: number;
  runsRequired: number | null;
  lastOverSummary: {
    over: number;
    runs: number;
    wickets: number;
    ballsCount: number;
  } | null;
  estimatedWinProbability: {
    teamA: string;
    teamB: string;
    teamAProbability: number;
    teamBProbability: number;
    situation: string;
    isEstimated: true;
  };
  recentBalls: Array<{
    over: string;
    batsman: string;
    bowler: string;
    runs: number;
    extras: number;
    extraType: string;
    isWicket: boolean;
  }>;
}

export async function gatherMatchStats(
  matchId: string
): Promise<VerifiedMatchStats> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId, innings: match.currentInnings },
    orderBy: { seq: 'asc' },
  });

  const batsmanMap = new Map<
    string,
    { name: string; runs: number; balls: number; fours: number; sixes: number }
  >();
  const bowlerMap = new Map<
    string,
    { name: string; runsConceded: number; wickets: number; legalBalls: number }
  >();

  let totalFours = 0;
  let totalSixes = 0;
  let lastWicketIdx = -1;

  for (let i = 0; i < balls.length; i += 1) {
    const ball = balls[i];
    if (ball.isWicket) {
      lastWicketIdx = i;
    }

    const bat = batsmanMap.get(ball.batsman) ?? {
      name: ball.batsman,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
    };

    if (ball.extraType === 'NONE' || ball.extraType === 'NO_BALL') {
      bat.runs += ball.runs;
    }
    if (ball.isLegal && ball.extraType !== 'BYE' && ball.extraType !== 'LEG_BYE') {
      bat.balls += 1;
    }
    if (ball.runs === 4 && ball.extraType === 'NONE') {
      bat.fours += 1;
      totalFours += 1;
    }
    if (ball.runs === 6 && ball.extraType === 'NONE') {
      bat.sixes += 1;
      totalSixes += 1;
    }
    batsmanMap.set(ball.batsman, bat);

    const bowl = bowlerMap.get(ball.bowler) ?? {
      name: ball.bowler,
      runsConceded: 0,
      wickets: 0,
      legalBalls: 0,
    };
    const isByeType = ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE';
    if (!isByeType) {
      bowl.runsConceded += ball.runs + ball.extras;
    }
    if (ball.isLegal) {
      bowl.legalBalls += 1;
    }
    if (ball.isWicket) {
      bowl.wickets += 1;
    }
    bowlerMap.set(ball.bowler, bowl);
  }

  const partnershipSlice = balls.slice(lastWicketIdx + 1);
  const partnershipRuns = partnershipSlice.reduce(
    (sum, b) => sum + b.runs + b.extras,
    0
  );
  const partnershipBalls = partnershipSlice.filter((b) => b.isLegal).length;
  const activeBatters = [match.striker, match.nonStriker].filter(
    (b): b is string => Boolean(b)
  );

  const lastBallInInnings = balls[balls.length - 1];
  const lastOverBalls = lastBallInInnings
    ? balls.filter((b) => b.over === lastBallInInnings.over)
    : [];
  const lastOverSummary = lastBallInInnings
    ? {
        over: lastBallInInnings.over,
        runs: lastOverBalls.reduce((s, b) => s + b.runs + b.extras, 0),
        wickets: lastOverBalls.filter((b) => b.isWicket).length,
        ballsCount: lastOverBalls.filter((b) => b.isLegal).length,
      }
    : null;

  const last12 = balls.slice(-12);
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
    recentRunsLast12: last12.reduce((s, b) => s + b.runs + b.extras, 0),
    recentWicketsLast12: last12.filter((b) => b.isWicket).length,
  });

  return {
    matchId: match.id,
    matchName: match.name,
    status: match.status,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    currentInnings: match.currentInnings,
    score: match.currentScore,
    wickets: match.wickets,
    overs: formatOvers(match.legalBalls),
    legalBalls: match.legalBalls,
    runRate: calculateRunRate(match.currentScore, match.legalBalls),
    requiredRunRate: calculateRequiredRunRate(
      match.targetScore,
      match.currentScore,
      match.legalBalls,
      match.totalOvers
    ),
    targetScore: match.targetScore,
    firstInningsScore: match.firstInningsScore,
    firstInningsWickets: match.firstInningsWickets,
    firstInningsOvers:
      match.firstInningsBalls !== null
        ? formatOvers(match.firstInningsBalls)
        : null,
    striker: match.striker,
    nonStriker: match.nonStriker,
    currentBowler: match.currentBowler,
    partnership:
      activeBatters.length > 0
        ? {
          runs: partnershipRuns,
          balls: partnershipBalls,
          batters: activeBatters,
        }
        : null,
    batsmanStats: Array.from(batsmanMap.values()).sort((a, b) => b.runs - a.runs),
    bowlerStats: Array.from(bowlerMap.values())
      .map((b) => ({
        ...b,
        overs: formatOvers(b.legalBalls),
      }))
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded),
    totalBoundaries: totalFours + totalSixes,
    totalFours,
    totalSixes,
    runsRequired:
      match.targetScore !== null
        ? Math.max(0, match.targetScore - match.currentScore)
        : null,
    lastOverSummary,
    estimatedWinProbability: {
      teamA: match.teamA,
      teamB: match.teamB,
      teamAProbability: winProb.teamAProbability,
      teamBProbability: winProb.teamBProbability,
      situation: winProb.situation,
      isEstimated: true,
    },
    recentBalls: balls.slice(-6).map((b) => ({
      over: `${b.over}.${b.ball}`,
      batsman: b.batsman,
      bowler: b.bowler,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      isWicket: b.isWicket,
    })),
  };
}

export async function askMatch(
  matchId: string,
  question: string
): Promise<{ answer: string }> {
  const stats = await gatherMatchStats(matchId);
  const answer = await answerMatchQuestionWithAI(question, stats);
  return { answer };
}
