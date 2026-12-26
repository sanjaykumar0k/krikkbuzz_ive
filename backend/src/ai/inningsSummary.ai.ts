import { prisma } from '../config/prisma.js';
import { calculateRunRate, formatOvers } from '../utils/cricket.js';
import { broadcastEvent } from '../websocket/index.js';
import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';

export interface InningsSummaryData {
  matchId: string;
  innings: number;
  team: string;
  score: number;
  wickets: number;
  overs: string;
  runRate: number;
  summary: string;
  highlights: [string, string, string];
  source: 'gemini' | 'fallback';
  createdAt: string;
}

interface ComputedInningsFacts {
  team: string;
  bowlingTeam: string;
  score: number;
  wickets: number;
  overs: string;
  runRate: number;
  fours: number;
  sixes: number;
  extras: number;
  topBatter: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  topBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  wicketsLostList: string[];
}

function buildFallbackInningsSummary(
  innings: number,
  facts: ComputedInningsFacts
): { summary: string; highlights: [string, string, string] } {
  const summary = `End of innings ${innings}: ${facts.team} posted ${facts.score}/${facts.wickets} in ${facts.overs} overs at a run rate of ${facts.runRate.toFixed(2)}.`;

  const h1 = facts.topBatter
    ? `Top scorer: ${facts.topBatter.name} made ${facts.topBatter.runs} runs off ${facts.topBatter.balls} balls (${facts.topBatter.fours} fours, ${facts.topBatter.sixes} sixes).`
    : `${facts.team} scored ${facts.score}/${facts.wickets} in ${facts.overs} overs.`;

  const h2 = facts.topBowler
    ? `Best bowling: ${facts.topBowler.name} finished with ${facts.topBowler.wickets}/${facts.topBowler.runs} in ${facts.topBowler.overs} overs for ${facts.bowlingTeam}.`
    : `${facts.bowlingTeam} conceded ${facts.extras} extras during the innings.`;

  const h3 =
    facts.fours + facts.sixes > 0
      ? `Boundary count: ${facts.fours + facts.sixes} total boundaries (${facts.fours} fours, ${facts.sixes} sixes) with ${facts.extras} extras conceded.`
      : `Disciplined bowling: ${facts.wickets} wicket${facts.wickets === 1 ? '' : 's'} fell and ${facts.extras} extras were conceded.`;

  return { summary, highlights: [h1, h2, h3] };
}

/**
 * Compute verified innings facts from PostgreSQL, generate an AI innings summary
 * with exactly 3 grounded highlights (with deterministic fallback), persist it,
 * and broadcast `innings_summary` over Socket.IO + native WebSocket.
 */
export async function generateAndPersistInningsSummary(
  matchId: string,
  innings: number
): Promise<InningsSummaryData | null> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return null;

  const balls = await prisma.ball.findMany({
    where: { matchId, innings },
    orderBy: { seq: 'asc' },
  });
  if (balls.length === 0) return null;

  const team = innings === 1 ? match.teamA : match.teamB;
  const bowlingTeam = innings === 1 ? match.teamB : match.teamA;

  let score = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  let extras = 0;
  const wicketsLostList: string[] = [];

  const batters = new Map<
    string,
    { name: string; runs: number; balls: number; fours: number; sixes: number }
  >();
  const bowlers = new Map<
    string,
    { name: string; wickets: number; runs: number; legalBalls: number }
  >();

  for (const ball of balls) {
    score += ball.runs + ball.extras;
    extras += ball.extras;
    if (ball.isLegal) legalBalls += 1;
    if (ball.isWicket) {
      wickets += 1;
      wicketsLostList.push(`${ball.batsman} (${ball.wicketType ?? 'out'}) b ${ball.bowler}`);
    }

    const b = batters.get(ball.batsman) ?? {
      name: ball.batsman,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
    };
    if (ball.extraType === 'NONE' || ball.extraType === 'NO_BALL') {
      b.runs += ball.runs;
    }
    if (ball.isLegal && ball.extraType !== 'BYE' && ball.extraType !== 'LEG_BYE') {
      b.balls += 1;
    }
    if (ball.runs === 4 && ball.extraType === 'NONE') {
      b.fours += 1;
      fours += 1;
    }
    if (ball.runs === 6 && ball.extraType === 'NONE') {
      b.sixes += 1;
      sixes += 1;
    }
    batters.set(ball.batsman, b);

    const bw = bowlers.get(ball.bowler) ?? {
      name: ball.bowler,
      wickets: 0,
      runs: 0,
      legalBalls: 0,
    };
    if (ball.extraType !== 'BYE' && ball.extraType !== 'LEG_BYE') {
      bw.runs += ball.runs + ball.extras;
    }
    if (ball.isLegal) bw.legalBalls += 1;
    if (ball.isWicket) bw.wickets += 1;
    bowlers.set(ball.bowler, bw);
  }

  const topBatter =
    Array.from(batters.values()).sort((a, b) => b.runs - a.runs)[0] ?? null;
  const topBowlerRaw =
    Array.from(bowlers.values()).sort(
      (a, b) => b.wickets - a.wickets || a.runs - b.runs
    )[0] ?? null;

  const facts: ComputedInningsFacts = {
    team,
    bowlingTeam,
    score,
    wickets,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(score, legalBalls),
    fours,
    sixes,
    extras,
    topBatter,
    topBowler: topBowlerRaw
      ? {
          name: topBowlerRaw.name,
          wickets: topBowlerRaw.wickets,
          runs: topBowlerRaw.runs,
          overs: formatOvers(topBowlerRaw.legalBalls),
        }
      : null,
    wicketsLostList: wicketsLostList.slice(0, 5),
  };

  let { summary, highlights } = buildFallbackInningsSummary(innings, facts);
  let source: 'gemini' | 'fallback' = 'fallback';

  if (isGeminiConfigured()) {
    const prompt = [
      'Write a concise cricket innings summary and EXACTLY 3 highlight bullet strings strictly from the verified JSON below.',
      'NEVER invent stats or events outside this JSON.',
      'Respond ONLY with JSON: {"summary": string, "highlights": [string, string, string]}',
      JSON.stringify({ innings, ...facts }),
    ].join('\n');

    const raw = await generateWithGemini({
      systemInstruction:
        'You are a cricket match analyst. Strictly ground every word in the supplied JSON and output valid JSON only.',
      prompt,
      temperature: 0.3,
      maxOutputTokens: 240,
      responseMimeType: 'application/json',
    });

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          summary?: unknown;
          highlights?: unknown;
        };
        if (
          typeof parsed.summary === 'string' &&
          parsed.summary.trim().length > 0 &&
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3 &&
          parsed.highlights.every((h) => typeof h === 'string' && h.trim().length > 0)
        ) {
          summary = parsed.summary.trim();
          highlights = [
            parsed.highlights[0].trim(),
            parsed.highlights[1].trim(),
            parsed.highlights[2].trim(),
          ];
          source = 'gemini';
        }
      } catch {
        // Keep safe deterministic fallback.
      }
    }
  }

  const saved = await prisma.inningsSummary.upsert({
    where: { matchId_innings: { matchId, innings } },
    update: {
      team,
      score,
      wickets,
      overs: facts.overs,
      runRate: facts.runRate,
      summary,
      highlights,
      source,
    },
    create: {
      matchId,
      innings,
      team,
      score,
      wickets,
      overs: facts.overs,
      runRate: facts.runRate,
      summary,
      highlights,
      source,
    },
  });

  const payload: InningsSummaryData = {
    matchId: saved.matchId,
    innings: saved.innings,
    team: saved.team,
    score: saved.score,
    wickets: saved.wickets,
    overs: saved.overs,
    runRate: saved.runRate,
    summary: saved.summary,
    highlights: (saved.highlights as [string, string, string]) ?? highlights,
    source: saved.source === 'gemini' ? 'gemini' : 'fallback',
    createdAt: saved.createdAt.toISOString(),
  };

  broadcastEvent(matchId, 'innings_summary', payload);
  return payload;
}

export async function getMatchInningsSummaries(
  matchId: string
): Promise<InningsSummaryData[]> {
  const rows = await prisma.inningsSummary.findMany({
    where: { matchId },
    orderBy: { innings: 'asc' },
  });

  return rows.map((row) => ({
    matchId: row.matchId,
    innings: row.innings,
    team: row.team,
    score: row.score,
    wickets: row.wickets,
    overs: row.overs,
    runRate: row.runRate,
    summary: row.summary,
    highlights: row.highlights as [string, string, string],
    source: row.source === 'gemini' ? 'gemini' : 'fallback',
    createdAt: row.createdAt.toISOString(),
  }));
}

