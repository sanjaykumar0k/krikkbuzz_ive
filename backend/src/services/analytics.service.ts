import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { formatOvers } from '../utils/cricket.js';

export interface PlayerMatchSummary {
  name: string;
  runs: number;
  ballsFaced: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  dotBallsFaced: number;
  dismissed: boolean;
  oversBowled: string;
  legalBallsBowled: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  dotBallsBowled: number;
  roleHint: 'Batter' | 'Bowler' | 'All-Rounder';
  perOverRuns: Array<{ over: number; label: string; runs: number; wickets: number }>;
}

function buildPlayerAggregates(balls: Array<{
  innings: number;
  over: number;
  batsman: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: string;
  isWicket: boolean;
  isLegal: boolean;
}>): Map<string, PlayerMatchSummary> {
  const map = new Map<
    string,
    {
      name: string;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      dotBallsFaced: number;
      dismissed: boolean;
      legalBallsBowled: number;
      runsConceded: number;
      wickets: number;
      dotBallsBowled: number;
      overMap: Map<string, { over: number; label: string; runs: number; wickets: number }>;
    }
  >();

  const ensure = (name: string) => {
    let entry = map.get(name);
    if (!entry) {
      entry = {
        name,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        dotBallsFaced: 0,
        dismissed: false,
        legalBallsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        dotBallsBowled: 0,
        overMap: new Map(),
      };
      map.set(name, entry);
    }
    return entry;
  };

  for (const ball of balls) {
    // Batting stats
    const bat = ensure(ball.batsman);
    if (ball.extraType === 'NONE' || ball.extraType === 'NO_BALL') {
      bat.runs += ball.runs;
    }
    if (ball.isLegal && ball.extraType !== 'BYE' && ball.extraType !== 'LEG_BYE') {
      bat.ballsFaced += 1;
      if (ball.runs === 0 && !ball.isWicket) {
        bat.dotBallsFaced += 1;
      }
    }
    if (ball.runs === 4 && ball.extraType === 'NONE') bat.fours += 1;
    if (ball.runs === 6 && ball.extraType === 'NONE') bat.sixes += 1;
    if (ball.isWicket) bat.dismissed = true;

    const batOverKey = `I${ball.innings}-O${ball.over}`;
    const batOver = bat.overMap.get(batOverKey) ?? {
      over: ball.over,
      label: `Ov ${ball.over + 1}`,
      runs: 0,
      wickets: 0,
    };
    if (ball.extraType === 'NONE' || ball.extraType === 'NO_BALL') {
      batOver.runs += ball.runs;
    }
    bat.overMap.set(batOverKey, batOver);

    // Bowling stats
    const bowl = ensure(ball.bowler);
    const isBye = ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE';
    if (!isBye) {
      bowl.runsConceded += ball.runs + ball.extras;
    }
    if (ball.isLegal) {
      bowl.legalBallsBowled += 1;
      if (ball.runs === 0 && (isBye || ball.extras === 0)) {
        bowl.dotBallsBowled += 1;
      }
    }
    if (ball.isWicket) {
      bowl.wickets += 1;
    }

    const bowlOverKey = `I${ball.innings}-O${ball.over}`;
    const bowlOver = bowl.overMap.get(bowlOverKey) ?? {
      over: ball.over,
      label: `Ov ${ball.over + 1}`,
      runs: 0,
      wickets: 0,
    };
    if (ball.isWicket) bowlOver.wickets += 1;
    bowl.overMap.set(bowlOverKey, bowlOver);
  }

  const result = new Map<string, PlayerMatchSummary>();
  for (const [name, p] of map.entries()) {
    const strikeRate =
      p.ballsFaced > 0 ? Number(((p.runs / p.ballsFaced) * 100).toFixed(1)) : 0;
    const economy =
      p.legalBallsBowled > 0
        ? Number(((p.runsConceded / p.legalBallsBowled) * 6).toFixed(2))
        : 0;
    const roleHint: PlayerMatchSummary['roleHint'] =
      p.ballsFaced > 0 && p.legalBallsBowled > 0
        ? 'All-Rounder'
        : p.legalBallsBowled > 0
          ? 'Bowler'
          : 'Batter';

    result.set(name, {
      name,
      runs: p.runs,
      ballsFaced: p.ballsFaced,
      strikeRate,
      fours: p.fours,
      sixes: p.sixes,
      dotBallsFaced: p.dotBallsFaced,
      dismissed: p.dismissed,
      oversBowled: formatOvers(p.legalBallsBowled),
      legalBallsBowled: p.legalBallsBowled,
      runsConceded: p.runsConceded,
      wickets: p.wickets,
      economy,
      dotBallsBowled: p.dotBallsBowled,
      roleHint,
      perOverRuns: Array.from(p.overMap.values()).sort((a, b) => a.over - b.over),
    });
  }

  return result;
}

export async function listMatchPlayers(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const aggregates = buildPlayerAggregates(balls);
  const players = Array.from(aggregates.values()).sort(
    (a, b) => b.runs - a.runs || b.wickets - a.wickets
  );

  return { matchId, players };
}

export async function getPlayerBattle(
  matchId: string,
  playerAName?: string,
  playerBName?: string
) {
  const { players } = await listMatchPlayers(matchId);
  if (players.length === 0) {
    return {
      matchId,
      availablePlayers: [],
      playerA: null,
      playerB: null,
      headToHead: {
        available: false,
        note: 'No deliveries recorded yet in this match.',
        matchups: [],
      },
      comparisonChart: [],
    };
  }

  const defaultA = players.find((p) => p.ballsFaced > 0)?.name ?? players[0].name;
  const defaultB =
    players.find((p) => p.name !== defaultA && p.legalBallsBowled > 0)?.name ??
    players.find((p) => p.name !== defaultA)?.name ??
    defaultA;

  const chosenA = players.find((p) => p.name === playerAName) ?? players.find((p) => p.name === defaultA)!;
  const chosenB = players.find((p) => p.name === playerBName) ?? players.find((p) => p.name === defaultB)!;

  // Query real head-to-head deliveries from PostgreSQL (never invented).
  const directBalls = await prisma.ball.findMany({
    where: {
      matchId,
      OR: [
        { batsman: chosenA.name, bowler: chosenB.name },
        { batsman: chosenB.name, bowler: chosenA.name },
      ],
    },
    orderBy: { seq: 'asc' },
  });

  const matchupMap = new Map<
    string,
    {
      batsman: string;
      bowler: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      wickets: number;
      dotBalls: number;
    }
  >();

  for (const ball of directBalls) {
    const key = `${ball.batsman}__${ball.bowler}`;
    const entry = matchupMap.get(key) ?? {
      batsman: ball.batsman,
      bowler: ball.bowler,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      wickets: 0,
      dotBalls: 0,
    };

    if (ball.extraType === 'NONE' || ball.extraType === 'NO_BALL') {
      entry.runs += ball.runs;
    }
    if (ball.isLegal && ball.extraType !== 'BYE' && ball.extraType !== 'LEG_BYE') {
      entry.balls += 1;
      if (ball.runs === 0 && !ball.isWicket) entry.dotBalls += 1;
    }
    if (ball.runs === 4 && ball.extraType === 'NONE') entry.fours += 1;
    if (ball.runs === 6 && ball.extraType === 'NONE') entry.sixes += 1;
    if (ball.isWicket) entry.wickets += 1;
    matchupMap.set(key, entry);
  }

  const matchups = Array.from(matchupMap.values()).map((m) => ({
    ...m,
    strikeRate: m.balls > 0 ? Number(((m.runs / m.balls) * 100).toFixed(1)) : 0,
  }));

  return {
    matchId,
    availablePlayers: players.map((p) => ({
      name: p.name,
      roleHint: p.roleHint,
      runs: p.runs,
      wickets: p.wickets,
    })),
    playerA: chosenA,
    playerB: chosenB,
    headToHead: {
      available: matchups.length > 0,
      note:
        matchups.length > 0
          ? 'Direct head-to-head statistics calculated from verified deliveries in this match.'
          : `No direct deliveries between ${chosenA.name} and ${chosenB.name} are recorded in the current database. Historical head-to-head data is unavailable.`,
      matchups,
    },
    comparisonChart: [
      { metric: 'Runs', playerA: chosenA.runs, playerB: chosenB.runs },
      { metric: 'Balls', playerA: chosenA.ballsFaced, playerB: chosenB.ballsFaced },
      { metric: 'Strike Rate', playerA: Math.round(chosenA.strikeRate), playerB: Math.round(chosenB.strikeRate) },
      { metric: 'Fours', playerA: chosenA.fours, playerB: chosenB.fours },
      { metric: 'Sixes', playerA: chosenA.sixes, playerB: chosenB.sixes },
      { metric: 'Wickets', playerA: chosenA.wickets, playerB: chosenB.wickets },
      { metric: 'Economy', playerA: Number(chosenA.economy.toFixed(1)), playerB: Number(chosenB.economy.toFixed(1)) },
    ],
  };
}

