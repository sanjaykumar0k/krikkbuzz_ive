import { z } from 'zod';
import { PREDICTION_BUCKETS } from '../utils/cricket.js';

export const createPredictionSchema = z.object({
  innings: z.coerce
    .number()
    .int()
    .min(1, 'Innings must be 1 or 2')
    .max(2, 'Innings must be 1 or 2'),
  over: z.coerce
    .number()
    .int()
    .min(0, 'Over must be 0 or greater')
    .max(49, 'Invalid over number'),
  bucket: z.enum(PREDICTION_BUCKETS, {
    errorMap: () => ({ message: 'Bucket must be one of: 0-5, 6-10, 11+' }),
  }),
});

export type CreatePredictionInput = z.infer<typeof createPredictionSchema>;

