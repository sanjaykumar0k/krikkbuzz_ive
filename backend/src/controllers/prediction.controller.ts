import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import {
  createPrediction,
  getPredictionInsights,
  getUserPredictions,
} from '../services/prediction.service.js';
import type { CreatePredictionInput } from '../validators/prediction.validator.js';

export async function submitPrediction(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const prediction = await createPrediction(
    req.params.id,
    req.user!.id,
    req.body as CreatePredictionInput
  );
  res.status(201).json({ prediction });
}

export async function listMyPredictions(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await getUserPredictions(req.params.id, req.user!.id);
  res.status(200).json(data);
}

export async function getInsights(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await getPredictionInsights(req.params.id, req.user?.id);
  res.status(200).json(data);
}

