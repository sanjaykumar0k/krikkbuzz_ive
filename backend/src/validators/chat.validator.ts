import { z } from 'zod';

export const createChatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(300, 'Message must be 300 characters or fewer'),
});

export const chatQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;
export type ChatQuery = z.infer<typeof chatQuerySchema>;

