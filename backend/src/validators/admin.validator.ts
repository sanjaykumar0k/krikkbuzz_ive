import { z } from 'zod';

export const simulateActionSchema = z
  .object({
    action: z
      .enum(['start', 'pause', 'resume', 'reset', 'step'])
      .optional()
      .default('step'),
  })
  .optional()
  .default({ action: 'step' });

export type SimulateActionInput = z.infer<typeof simulateActionSchema>;

