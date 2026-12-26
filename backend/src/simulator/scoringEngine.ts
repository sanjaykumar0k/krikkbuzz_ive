import { ExtraType, MatchStatus, type Ball, type Match } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { calculateRunRate, formatOvers } from '../utils/cricket.js';
import { scorePredictionsForOver } from '../services/prediction.service.js';
import { getTeamRoster } from './rosters.js';
import { generateFallbackCommentary } from './commentary.js';

export interface BallOutcome {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  isLegal: boolean;
}

export interface GeneratedBallResult {
  ball: Ball;
  match: Match;
  overCompleted: boolean;
  inningsChanged: boolean;
  matchCompleted: boolean;
  scoredPredictionsCount: number;
  completedOverInfo?: { innings: number; over: number };
}

export interface BallBroadcastPayload {
  type: 'ball';
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  bowler: string;
  runs: number;
  wickets: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  isLegal: boolean;
  commentary: string;
  score: number;
  overs: string;
  runRate: number;
  battingTeam: string;
  bowlingTeam: string;
  targetScore: number | null;
  status: MatchStatus;
  createdAt: string;
  emittedAt: number;
}

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught behind', 'run out'];

/** Generate a realistic weighted T20 cricket delivery outcome. */
export function rollDeliveryOutcome(rand: () => number = Math.random): BallOutcome {
  const r = rand();

  if (r < 0.28) {
    return { runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.57) {
    return { runs: 1, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.69) {
    return { runs: 2, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.71) {
    return { runs: 3, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.83) {
    return { runs: 4, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.90) {
    return { runs: 6, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true };
  }
  if (r < 0.945) {
    const wt = WICKET_TYPES[Math.floor(rand() * WICKET_TYPES.length)];
    return { runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: true, wicketType: wt, isLegal: true };
  }
  if (r < 0.97) {
    return { runs: 0, extras: 1, extraType: ExtraType.WIDE, isWicket: false, wicketType: null, isLegal: false };
  }
  if (r < 0.985) {
    const extraRunsOffBat = rand() < 0.35 ? 1 : rand() < 0.15 ? 4 : 0;
    return { runs: extraRunsOffBat, extras: 1, extraType: ExtraType.NO_BALL, isWicket: false, wicketType: null, isLegal: false };
  }
  if (r < 0.993) {
    return { runs: 0, extras: 1, extraType: ExtraType.BYE, isWicket: false, wicketType: null, isLegal: true };
  }
  return { runs: 0, extras: 1, extraType: ExtraType.LEG_BYE, isWicket: false, wicketType: null, isLegal: true };
}

/** Build the exact WebSocket payload for a persisted ball and updated match state. */
export function buildBallBroadcastPayload(
  ball: Ball,
  match: Match
): BallBroadcastPayload {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    batsman: ball.batsman,
    bowler: ball.bowler,
    runs: ball.runs,
    wickets: match.wickets,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    isLegal: ball.isLegal,
    commentary: ball.commentary,
    score: match.currentScore,
    overs: formatOvers(match.legalBalls),
    runRate: calculateRunRate(match.currentScore, match.legalBalls),
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    targetScore: match.targetScore,
    status: match.status,
    createdAt: ball.createdAt.toISOString(),
    emittedAt: Date.now(),
  };
}

/** Per-match async mutex so concurrent calls never race on seq numbers or score updates. */
const matchMutexChains = new Map<string, Promise<unknown>>();

export async function withMatchLock<T>(
  matchId: string,
  fn: () => Promise<T>
): Promise<T> {
  const previous = matchMutexChains.get(matchId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  matchMutexChains.set(
    matchId,
    previous.catch(() => undefined).then(() => current)
  );

  await previous.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (matchMutexChains.get(matchId) === current) {
      matchMutexChains.delete(matchId);
    }
  }
}

/** Reset a match cleanly back to 0/0 (0.0 overs), 1st innings, clearing balls & predictions. */
export async function resetMatchState(matchId: string): Promise<Match> {
  return withMatchLock(matchId, async () => {
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    const battingRoster = getTeamRoster(match.teamA);
    const bowlingRoster = getTeamRoster(match.teamB);

    return prisma.$transaction(async (tx) => {
      await tx.ball.deleteMany({ where: { matchId } });
      await tx.prediction.deleteMany({ where: { matchId } });
      await tx.inningsSummary.deleteMany({ where: { matchId } });
      await tx.matchPredictionAnalytics.deleteMany({ where: { matchId } });

      return tx.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.LIVE,
          currentInnings: 1,
          currentScore: 0,
          wickets: 0,
          legalBalls: 0,
          targetScore: null,
          battingTeam: match.teamA,
          bowlingTeam: match.teamB,
          striker: battingRoster.batters[0],
          nonStriker: battingRoster.batters[1],
          currentBowler: bowlingRoster.bowlers[0],
          firstInningsScore: null,
          firstInningsWickets: null,
          firstInningsBalls: null,
          lastSeq: 0,
        },
      });
    });
  });
}

function pickNextBowler(
  bowlers: string[],
  currentBowler: string,
  overIndex: number
): string {
  const candidate = bowlers[overIndex % bowlers.length];
  if (candidate !== currentBowler || bowlers.length <= 1) {
    return candidate;
  }
  return bowlers[(overIndex + 1) % bowlers.length];
}

/**
 * Apply one delivery (either randomly generated or explicitly provided for deterministic testing)
 * atomically inside a PostgreSQL transaction.
 */
export async function applyDelivery(
  matchId: string,
  explicitOutcome?: BallOutcome,
  options?: { allowAutoRestart?: boolean }
): Promise<GeneratedBallResult> {
  return withMatchLock(matchId, async () => {
    let match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
    }

    if (match.status === MatchStatus.COMPLETED) {
      if (options?.allowAutoRestart) {
        const baseMatch = match;
        const battingRoster = getTeamRoster(baseMatch.teamA);
        const bowlingRoster = getTeamRoster(baseMatch.teamB);
        match = await prisma.$transaction(async (tx) => {
          await tx.ball.deleteMany({ where: { matchId } });
          await tx.prediction.deleteMany({ where: { matchId } });
          await tx.inningsSummary.deleteMany({ where: { matchId } });
          await tx.matchPredictionAnalytics.deleteMany({ where: { matchId } });
          return tx.match.update({
            where: { id: matchId },
            data: {
              status: MatchStatus.LIVE,
              currentInnings: 1,
              currentScore: 0,
              wickets: 0,
              legalBalls: 0,
              targetScore: null,
              battingTeam: baseMatch.teamA,
              bowlingTeam: baseMatch.teamB,
              striker: battingRoster.batters[0],
              nonStriker: battingRoster.batters[1],
              currentBowler: bowlingRoster.bowlers[0],
              firstInningsScore: null,
              firstInningsWickets: null,
              firstInningsBalls: null,
              lastSeq: 0,
            },
          });
        });
      } else {
        throw new AppError(
          409,
          'Match is already completed. Reset the match to simulate again.',
          'MATCH_COMPLETED'
        );
      }
    }

    const battingRoster = getTeamRoster(match.battingTeam);
    const bowlingRoster = getTeamRoster(match.bowlingTeam);

    const outcome = explicitOutcome ?? rollDeliveryOutcome();

    const prevInnings = match.currentInnings;
    const prevScore = match.currentScore;
    const prevWickets = match.wickets;
    const prevLegalBalls = match.legalBalls;
    const striker = match.striker ?? battingRoster.batters[0];
    const nonStriker = match.nonStriker ?? battingRoster.batters[1];
    const bowler = match.currentBowler ?? bowlingRoster.bowlers[0];

    const over = Math.floor(prevLegalBalls / 6);
    const ballInOver = (prevLegalBalls % 6) + 1;

    const totalRunsThisBall = outcome.runs + outcome.extras;
    const newScore = prevScore + totalRunsThisBall;
    const newWickets = prevWickets + (outcome.isWicket ? 1 : 0);
    const newLegalBalls = prevLegalBalls + (outcome.isLegal ? 1 : 0);
    const nextSeq = match.lastSeq + 1;

    // Strike rotation on odd runs (runs off bat, or odd bye/leg-bye extras).
    let nextStriker = striker;
    let nextNonStriker = nonStriker;
    let nextBowler = bowler;

    if (outcome.isWicket) {
      const nextBatterIdx = Math.min(
        battingRoster.batters.length - 1,
        newWickets + 1
      );
      nextStriker = battingRoster.batters[nextBatterIdx] ?? `Batter ${newWickets + 2}`;
    } else {
      const runsForStrikeRotation =
        outcome.extraType === ExtraType.BYE || outcome.extraType === ExtraType.LEG_BYE
          ? outcome.extras
          : outcome.runs;
      if (runsForStrikeRotation % 2 === 1) {
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      }
    }

    const overCompleted = outcome.isLegal && newLegalBalls % 6 === 0;
    if (overCompleted) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      const nextOverIndex = Math.floor(newLegalBalls / 6);
      nextBowler = pickNextBowler(bowlingRoster.bowlers, bowler, nextOverIndex);
    }

    const maxBalls = match.totalOvers * 6;
    const inningsAllOut = newWickets >= 10;
    const inningsOversDone = newLegalBalls >= maxBalls;
    const chaseAchieved =
      prevInnings === 2 &&
      match.targetScore !== null &&
      newScore >= match.targetScore;

    let inningsChanged = false;
    let matchCompleted = false;

    const updateMatchData: Partial<Match> & {
      currentScore: number;
      wickets: number;
      legalBalls: number;
      striker: string;
      nonStriker: string;
      currentBowler: string;
      lastSeq: number;
    } = {
      currentScore: newScore,
      wickets: newWickets,
      legalBalls: newLegalBalls,
      striker: nextStriker,
      nonStriker: nextNonStriker,
      currentBowler: nextBowler,
      lastSeq: nextSeq,
    };

    if (prevInnings === 1 && (inningsAllOut || inningsOversDone)) {
      inningsChanged = true;
      const newBattingRoster = getTeamRoster(match.bowlingTeam);
      const newBowlingRoster = getTeamRoster(match.battingTeam);
      updateMatchData.firstInningsScore = newScore;
      updateMatchData.firstInningsWickets = newWickets;
      updateMatchData.firstInningsBalls = newLegalBalls;
      updateMatchData.targetScore = newScore + 1;
      updateMatchData.currentInnings = 2;
      updateMatchData.currentScore = 0;
      updateMatchData.wickets = 0;
      updateMatchData.legalBalls = 0;
      updateMatchData.battingTeam = match.bowlingTeam;
      updateMatchData.bowlingTeam = match.battingTeam;
      updateMatchData.striker = newBattingRoster.batters[0];
      updateMatchData.nonStriker = newBattingRoster.batters[1];
      updateMatchData.currentBowler = newBowlingRoster.bowlers[0];
      updateMatchData.status = MatchStatus.LIVE;
    } else if (prevInnings === 2 && (chaseAchieved || inningsAllOut || inningsOversDone)) {
      matchCompleted = true;
      updateMatchData.status = MatchStatus.COMPLETED;
    }

    const commentary = generateFallbackCommentary(
      {
        batsman: striker,
        bowler,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
      },
      nextSeq
    );

    const result = await prisma.$transaction(async (tx) => {
      const createdBall = await tx.ball.create({
        data: {
          matchId,
          seq: nextSeq,
          innings: prevInnings,
          over,
          ball: ballInOver,
          batsman: striker,
          bowler,
          runs: outcome.runs,
          extras: outcome.extras,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType,
          isLegal: outcome.isLegal,
          commentary,
        },
      });

      const updatedMatch = await tx.match.update({
        where: { id: matchId },
        data: updateMatchData,
      });

      return { createdBall, updatedMatch };
    });

    let scoredPredictionsCount = 0;
    let completedOverInfo: { innings: number; over: number } | undefined;

    if (overCompleted || inningsChanged || matchCompleted) {
      completedOverInfo = { innings: prevInnings, over };
      scoredPredictionsCount = await scorePredictionsForOver(
        matchId,
        prevInnings,
        over
      );
    }

    return {
      ball: result.createdBall,
      match: result.updatedMatch,
      overCompleted,
      inningsChanged,
      matchCompleted,
      scoredPredictionsCount,
      completedOverInfo,
    };
  });
}
