import { z } from 'zod';

export const matchIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Match ID is required').max(64),
});

export const ballsQuerySchema = z.object({
  since: z.coerce
    .number()
    .int('since must be an integer')
    .min(0, 'since must be non-negative')
    .default(0),
});

export type MatchIdParam = z.infer<typeof matchIdParamSchema>;
export type BallsQuery = z.infer<typeof ballsQuerySchema>;

