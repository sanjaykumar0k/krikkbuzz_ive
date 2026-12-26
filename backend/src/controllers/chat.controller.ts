import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import {
  getFanZoneSummary,
  listChatMessages,
  postChatMessage,
  sendFanReaction,
} from '../services/chat.service.js';
import type {
  ChatQuery,
  CreateChatMessageInput,
} from '../validators/chat.validator.js';

export async function getChatMessages(
  req: Request,
  res: Response
): Promise<void> {
  const { limit } = req.query as unknown as ChatQuery;
  const messages = await listChatMessages(req.params.id, limit ?? 50);
  res.status(200).json({ messages });
}

export async function createChatMessage(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { text } = req.body as CreateChatMessageInput;
  const message = await postChatMessage(req.params.id, req.user!.id, text);
  res.status(201).json({ message });
}

export async function getFanZone(req: Request, res: Response): Promise<void> {
  const summary = await getFanZoneSummary(req.params.id);
  res.status(200).json(summary);
}

export async function postReaction(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
  const ballSeq =
    typeof req.body?.ballSeq === 'number' && Number.isFinite(req.body.ballSeq)
      ? req.body.ballSeq
      : undefined;
  const actorKey = req.user?.id || req.ip || 'anon';
  const result = await sendFanReaction(
    req.params.id,
    emoji,
    actorKey,
    req.user?.name,
    req.user?.id,
    ballSeq
  );
  res.status(201).json(result);
}

