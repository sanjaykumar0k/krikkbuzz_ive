import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import {
  createMatch,
  deleteMatchAsAdmin,
  getMatchBallsSince,
  getMatchById,
  listMatches,
  updateMatchMetadata,
} from '../services/match.service.js';
import { getMatchInningsSummaries } from '../ai/index.js';
import { castPollVote, getMatchPolls } from '../services/poll.service.js';
import { broadcastGlobalEvent } from '../websocket/index.js';
import type { BallsQuery } from '../validators/match.validator.js';

export async function getMatches(_req: Request, res: Response): Promise<void> {
  const matches = await listMatches();
  res.status(200).json({ matches });
}

export async function createNewMatch(req: AuthenticatedRequest, res: Response): Promise<void> {
  const match = await createMatch(
    {
      id: typeof req.body?.id === 'string' ? req.body.id : undefined,
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
      teamA: typeof req.body?.teamA === 'string' ? req.body.teamA : '',
      teamB: typeof req.body?.teamB === 'string' ? req.body.teamB : '',
      totalOvers: typeof req.body?.totalOvers === 'number' ? req.body.totalOvers : Number(req.body?.totalOvers ?? 20),
    },
    req.user?.id
  );
  broadcastGlobalEvent('matches_updated', { action: 'create', matchId: match.id });
  res.status(201).json({ match });
}

export async function updateMatch(req: AuthenticatedRequest, res: Response): Promise<void> {
  const allowedStatuses = ['SCHEDULED', 'LIVE', 'PAUSED', 'COMPLETED'] as const;
  const status = allowedStatuses.includes(req.body?.status) ? req.body.status : undefined;
  const name = typeof req.body?.name === 'string' ? req.body.name : undefined;
  const match = await updateMatchMetadata(req.params.id, { name, status }, req.user?.id);
  broadcastGlobalEvent('matches_updated', { action: 'update', matchId: match.id });
  res.status(200).json({ match });
}

export async function removeMatch(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await deleteMatchAsAdmin(req.params.id, req.user?.id);
  broadcastGlobalEvent('matches_updated', { action: 'delete', matchId: req.params.id });
  res.status(200).json(result);
}

export async function getMatch(req: Request, res: Response): Promise<void> {
  const match = await getMatchById(req.params.id);
  res.status(200).json({ match });
}

export async function getBalls(req: Request, res: Response): Promise<void> {
  const { since } = req.query as unknown as BallsQuery;
  const balls = await getMatchBallsSince(req.params.id, since ?? 0);
  res.status(200).json({ balls });
}

export async function getSummaries(req: Request, res: Response): Promise<void> {
  const summaries = await getMatchInningsSummaries(req.params.id);
  res.status(200).json({ summaries });
}

export async function listPolls(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const polls = await getMatchPolls(req.params.id, req.user?.id);
  res.status(200).json({ polls });
}

export async function votePoll(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const pollId = typeof req.body?.pollId === 'string' ? req.body.pollId : '';
  const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId : '';
  const polls = await castPollVote(req.params.id, pollId, optionId, req.user!.id);
  res.status(201).json({ polls });
}

