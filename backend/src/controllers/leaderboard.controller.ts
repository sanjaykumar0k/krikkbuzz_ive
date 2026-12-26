import type { Request, Response } from 'express';
import { getMatchLeaderboard } from '../services/leaderboard.service.js';

export async function getLeaderboard(
  req: Request,
  res: Response
): Promise<void> {
  const leaderboard = await getMatchLeaderboard(req.params.id);
  res.status(200).json({ leaderboard });
}

