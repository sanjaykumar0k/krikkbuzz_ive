import type { Ball, Match } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { getTeamRoster } from '../simulator/rosters.js';
import { ensureDefaultPollsForMatch } from './poll.service.js';
import { recordAuditLog } from './audit.service.js';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  getCurrentOverIndex,
} from '../utils/cricket.js';

export interface FormattedMatch extends Match {
  overs: string;
  currentOver: number;
  runRate: number;
  requiredRunRate: number | null;
  lastSixBalls: Ball[];
}

export function formatMatchSummary(
  match: Match,
  lastSixBalls: Ball[] = []
): FormattedMatch {
  return {
    ...match,
    overs: formatOvers(match.legalBalls),
    currentOver: getCurrentOverIndex(match.legalBalls),
    runRate: calculateRunRate(match.currentScore, match.legalBalls),
    requiredRunRate: calculateRequiredRunRate(
      match.targetScore,
      match.currentScore,
      match.legalBalls,
      match.totalOvers
    ),
    lastSixBalls,
  };
}

export async function listMatches(): Promise<FormattedMatch[]> {
  const matches = await prisma.match.findMany({
    orderBy: [{ createdAt: 'desc' }],
  });

  const summaries = await Promise.all(
    matches.map(async (match) => {
      const recentBalls = await prisma.ball.findMany({
        where: { matchId: match.id, innings: match.currentInnings },
        orderBy: { seq: 'desc' },
        take: 6,
      });
      return formatMatchSummary(match, recentBalls.reverse());
    })
  );

  return summaries;
}

export async function getMatchById(matchId: string): Promise<FormattedMatch> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const recentBalls = await prisma.ball.findMany({
    where: { matchId: match.id, innings: match.currentInnings },
    orderBy: { seq: 'desc' },
    take: 6,
  });

  return formatMatchSummary(match, recentBalls.reverse());
}

export async function getMatchBallsSince(
  matchId: string,
  since: number
): Promise<Ball[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  return prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
  });
}

export async function ensureMatchExists(matchId: string): Promise<Match> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }
  return match;
}

export interface CreateMatchInput {
  id?: string;
  name?: string;
  teamA: string;
  teamB: string;
  totalOvers?: number;
}

export async function createMatch(input: CreateMatchInput, adminId?: string): Promise<FormattedMatch> {
  const teamA = input.teamA.trim();
  const teamB = input.teamB.trim();
  if (!teamA || !teamB) {
    throw new AppError(400, 'Both teamA and teamB are required.', 'VALIDATION_ERROR');
  }
  if (teamA.toLowerCase() === teamB.toLowerCase()) {
    throw new AppError(400, 'Teams must be different.', 'VALIDATION_ERROR');
  }

  const totalOvers = Math.min(50, Math.max(2, Number(input.totalOvers ?? 20)));
  const slugBase = (input.id?.trim() || `${teamA}-vs-${teamB}-${Date.now().toString(36)}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const existing = await prisma.match.findUnique({ where: { id: slugBase }, select: { id: true } });
  if (existing) {
    throw new AppError(409, `A match with id '${slugBase}' already exists.`, 'MATCH_EXISTS');
  }

  const battingRoster = getTeamRoster(teamA);
  const bowlingRoster = getTeamRoster(teamB);

  const created = await prisma.match.create({
    data: {
      id: slugBase,
      name: input.name?.trim() || `${teamA} vs ${teamB} - Live T20`,
      teamA,
      teamB,
      status: 'LIVE',
      totalOvers,
      currentInnings: 1,
      currentScore: 0,
      wickets: 0,
      legalBalls: 0,
      battingTeam: teamA,
      bowlingTeam: teamB,
      striker: battingRoster.batters[0],
      nonStriker: battingRoster.batters[1],
      currentBowler: bowlingRoster.bowlers[0],
      lastSeq: 0,
    },
  });

  await ensureDefaultPollsForMatch(created.id);
  if (adminId) {
    await recordAuditLog({
      adminId,
      action: 'MATCH_CREATE',
      targetType: 'Match',
      targetId: created.id,
      description: `Created live match "${created.name}" (${created.totalOvers} overs).`,
    }).catch(() => undefined);
  }
  return formatMatchSummary(created, []);
}

export async function updateMatchMetadata(
  matchId: string,
  input: { name?: string; status?: 'SCHEDULED' | 'LIVE' | 'PAUSED' | 'COMPLETED' },
  adminId?: string
): Promise<FormattedMatch> {
  const existing = await prisma.match.findUnique({ where: { id: matchId } });
  if (!existing) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }
  const updated = await prisma.match.update({
    where: { id: matchId },
    data: {
      ...(input.name?.trim() ? { name: input.name.trim() } : {}),
      ...(input.status ? { status: input.status } : {}),
    },
  });
  if (adminId) {
    await recordAuditLog({
      adminId,
      action: 'MATCH_UPDATE',
      targetType: 'Match',
      targetId: matchId,
      description: `Updated match ${matchId} (name: ${updated.name}, status: ${updated.status}).`,
    }).catch(() => undefined);
  }
  return formatMatchSummary(updated, []);
}

export async function deleteMatchAsAdmin(matchId: string, adminId?: string) {
  if (matchId === 'demo') {
    throw new AppError(400, 'The primary demo match cannot be deleted.', 'DEMO_PROTECTED');
  }
  const existing = await prisma.match.findUnique({ where: { id: matchId } });
  if (!existing) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }
  await prisma.match.delete({ where: { id: matchId } });
  if (adminId) {
    await recordAuditLog({
      adminId,
      action: 'MATCH_DELETE',
      targetType: 'Match',
      targetId: matchId,
      description: `Deleted match "${existing.name}" (${matchId}).`,
    }).catch(() => undefined);
  }
  return { deleted: true, id: matchId };
}

