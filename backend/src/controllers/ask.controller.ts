import type { Request, Response } from 'express';
import { askMatch } from '../services/ask.service.js';
import type { AskMatchInput } from '../validators/ask.validator.js';

export async function askMatchQuestion(
  req: Request,
  res: Response
): Promise<void> {
  const { question } = req.body as AskMatchInput;
  const result = await askMatch(req.params.id, question);
  res.status(200).json(result);
}

