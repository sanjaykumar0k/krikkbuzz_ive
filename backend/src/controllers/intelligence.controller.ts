import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import {
  getMatchPredictionAnalytics,
  getWinProbabilityReport,
} from '../services/intelligence.service.js';
import { getMatchShotMap } from '../services/shotMap.service.js';
import { getPlayerBattle, listMatchPlayers } from '../services/analytics.service.js';
import { getUserGamification } from '../services/gamification.service.js';

export async function getWinProbability(req: Request, res: Response): Promise<void> {
  const report = await getWinProbabilityReport(req.params.id);
  res.status(200).json(report);
}

export async function getPredictionAnalytics(req: Request, res: Response): Promise<void> {
  const analytics = await getMatchPredictionAnalytics(req.params.id);
  res.status(200).json(analytics);
}

export async function getShotMap(req: Request, res: Response): Promise<void> {
  const inningsRaw = req.query.innings;
  const overRaw = req.query.over;
  const batsmanRaw = req.query.batsman;

  const innings =
    typeof inningsRaw === 'string' && inningsRaw.trim() !== '' && Number.isFinite(Number(inningsRaw))
      ? Number(inningsRaw)
      : undefined;
  const over =
    typeof overRaw === 'string' && overRaw.trim() !== '' && Number.isFinite(Number(overRaw))
      ? Number(overRaw)
      : undefined;
  const batsman =
    typeof batsmanRaw === 'string' && batsmanRaw.trim() !== ''
      ? batsmanRaw.trim()
      : undefined;

  const shotMap = await getMatchShotMap(req.params.id, { innings, over, batsman });
  res.status(200).json(shotMap);
}

export async function getPlayers(req: Request, res: Response): Promise<void> {
  const data = await listMatchPlayers(req.params.id);
  res.status(200).json(data);
}

export async function getPlayerBattleComparison(req: Request, res: Response): Promise<void> {
  const playerA = typeof req.query.playerA === 'string' ? req.query.playerA : undefined;
  const playerB = typeof req.query.playerB === 'string' ? req.query.playerB : undefined;
  const battle = await getPlayerBattle(req.params.id, playerA, playerB);
  res.status(200).json(battle);
}

export async function getMyAchievements(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const gamification = await getUserGamification(req.user!.id);
  res.status(200).json(gamification);
}

