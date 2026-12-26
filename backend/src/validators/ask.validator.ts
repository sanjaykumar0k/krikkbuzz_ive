import { z } from 'zod';

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(300, 'Question must be 300 characters or fewer'),
});

export type AskMatchInput = z.infer<typeof askMatchSchema>;

