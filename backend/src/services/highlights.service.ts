import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { formatOvers } from '../utils/cricket.js';

export interface MatchHighlightItem {
  id: string;
  type: 'biggest_over' | 'wicket' | 'six' | 'over_recap' | 'milestone';
  badge: string;
  title: string;
  detail: string;
  innings: number;
  overLabel: string;
  seq: number;
}

export async function getMatchHighlights(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  if (balls.length === 0) {
    return {
      matchId,
      latestOverRecap: null,
      turningPoints: [] as MatchHighlightItem[],
      stats: { totalFours: 0, totalSixes: 0, totalWickets: 0, totalBalls: 0 },
    };
  }

  const overMap = new Map<
    string,
    { innings: number; over: number; runs: number; wickets: number; fours: number; sixes: number; legalBalls: number; lastSeq: number }
  >();

  const turningPoints: MatchHighlightItem[] = [];
  let totalFours = 0;
  let totalSixes = 0;
  let totalWickets = 0;

  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const ov = overMap.get(key) ?? {
      innings: b.innings,
      over: b.over,
      runs: 0,
      wickets: 0,
      fours: 0,
      sixes: 0,
      legalBalls: 0,
      lastSeq: b.seq,
    };
    ov.runs += b.runs + b.extras;
    ov.lastSeq = b.seq;
    if (b.isLegal) ov.legalBalls += 1;

    if (b.isWicket) {
      ov.wickets += 1;
      totalWickets += 1;
      turningPoints.push({
        id: `wkt-${b.seq}`,
        type: 'wicket',
        badge: 'WICKET',
        title: `${b.batsman} dismissed (${b.wicketType ?? 'out'})`,
        detail: `${b.bowler} struck on delivery ${b.over}.${b.ball} (Inn ${b.innings}).`,
        innings: b.innings,
        overLabel: `${b.over}.${b.ball}`,
        seq: b.seq,
      });
    } else if (b.runs === 6 && b.extraType === 'NONE') {
      ov.sixes += 1;
      totalSixes += 1;
      turningPoints.push({
        id: `six-${b.seq}`,
        type: 'six',
        badge: 'SIX',
        title: `${b.batsman} launched ${b.bowler} for SIX`,
        detail: b.commentary,
        innings: b.innings,
        overLabel: `${b.over}.${b.ball}`,
        seq: b.seq,
      });
    } else if (b.runs === 4 && b.extraType === 'NONE') {
      ov.fours += 1;
      totalFours += 1;
    }

    overMap.set(key, ov);
  }

  const oversSorted = Array.from(overMap.values()).sort((a, b) =>
    a.innings !== b.innings ? a.innings - b.innings : a.over - b.over
  );

  const biggestOver = [...oversSorted].sort((a, b) => b.runs - a.runs)[0];
  if (biggestOver && biggestOver.runs >= 10) {
    turningPoints.push({
      id: `big-${biggestOver.innings}-${biggestOver.over}`,
      type: 'biggest_over',
      badge: 'BIG OVER',
      title: `Over ${biggestOver.over + 1} (Inn ${biggestOver.innings}) — ${biggestOver.runs} runs`,
      detail: `${biggestOver.fours} four(s), ${biggestOver.sixes} six(es), ${biggestOver.wickets} wicket(s).`,
      innings: biggestOver.innings,
      overLabel: `Over ${biggestOver.over + 1}`,
      seq: biggestOver.lastSeq,
    });
  }

  // Latest completed over recap
  const completedOvers = oversSorted.filter((o) => o.legalBalls >= 6);
  const latestComplete = completedOvers[completedOvers.length - 1] ?? null;
  const latestOverRecap = latestComplete
    ? {
        innings: latestComplete.innings,
        over: latestComplete.over + 1,
        runs: latestComplete.runs,
        wickets: latestComplete.wickets,
        fours: latestComplete.fours,
        sixes: latestComplete.sixes,
        headline:
          latestComplete.wickets >= 2
            ? `Double-strike over! ${latestComplete.wickets} wickets fell for ${latestComplete.runs} runs.`
            : latestComplete.runs >= 14
              ? `Explosive over — ${latestComplete.runs} runs plundered (${latestComplete.fours}×4, ${latestComplete.sixes}×6).`
              : latestComplete.runs <= 5
                ? `Tight disciplined over — just ${latestComplete.runs} runs conceded.`
                : `Steady over producing ${latestComplete.runs} runs with ${latestComplete.wickets} wicket(s).`,
      }
    : null;

  return {
    matchId,
    latestOverRecap,
    turningPoints: turningPoints.sort((a, b) => b.seq - a.seq).slice(0, 16),
    stats: {
      totalFours,
      totalSixes,
      totalWickets,
      totalBalls: balls.length,
    },
  };
}

export async function getBowlingSpells(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const bowlerMap = new Map<
    string,
    {
      bowler: string;
      legalBalls: number;
      runsConceded: number;
      wickets: number;
      dots: number;
      foursConceded: number;
      sixesConceded: number;
      oversMap: Map<string, { over: number; innings: number; runs: number; wickets: number; dots: number; legalBalls: number }>;
    }
  >();

  for (const b of balls) {
    const entry = bowlerMap.get(b.bowler) ?? {
      bowler: b.bowler,
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
      dots: 0,
      foursConceded: 0,
      sixesConceded: 0,
      oversMap: new Map(),
    };
    const isBye = b.extraType === 'BYE' || b.extraType === 'LEG_BYE';
    const runs = isBye ? 0 : b.runs + b.extras;

    entry.runsConceded += runs;
    if (b.isLegal) {
      entry.legalBalls += 1;
      if (runs === 0 && !b.isWicket) entry.dots += 1;
    }
    if (b.isWicket) entry.wickets += 1;
    if (b.runs === 4 && b.extraType === 'NONE') entry.foursConceded += 1;
    if (b.runs === 6 && b.extraType === 'NONE') entry.sixesConceded += 1;

    const overKey = `${b.innings}-${b.over}`;
    const ov = entry.oversMap.get(overKey) ?? {
      over: b.over + 1,
      innings: b.innings,
      runs: 0,
      wickets: 0,
      dots: 0,
      legalBalls: 0,
    };
    ov.runs += runs;
    if (b.isWicket) ov.wickets += 1;
    if (b.isLegal) {
      ov.legalBalls += 1;
      if (runs === 0 && !b.isWicket) ov.dots += 1;
    }
    entry.oversMap.set(overKey, ov);

    bowlerMap.set(b.bowler, entry);
  }

  const spells = Array.from(bowlerMap.values())
    .map((e) => ({
      bowler: e.bowler,
      overs: formatOvers(e.legalBalls),
      legalBalls: e.legalBalls,
      runsConceded: e.runsConceded,
      wickets: e.wickets,
      dots: e.dots,
      foursConceded: e.foursConceded,
      sixesConceded: e.sixesConceded,
      economy:
        e.legalBalls > 0 ? Number(((e.runsConceded / e.legalBalls) * 6).toFixed(2)) : 0,
      overBreakdown: Array.from(e.oversMap.values()).sort((a, b) =>
        a.innings !== b.innings ? a.innings - b.innings : a.over - b.over
      ),
    }))
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);

  return { matchId, spells };
}

