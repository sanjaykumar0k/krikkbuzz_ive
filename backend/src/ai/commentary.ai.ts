import type { Ball } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { generateFallbackCommentary } from '../simulator/commentary.js';
import { broadcastEvent } from '../websocket/index.js';
import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';

export interface CommentaryResult {
  text: string;
  source: 'gemini' | 'fallback';
}

/**
 * Generate one concise line of cricket commentary using ONLY the supplied delivery data.
 * Falls back safely to deterministic commentary if Gemini is unavailable.
 */
export async function generateBallCommentary(
  ball: Pick<
    Ball,
    | 'seq'
    | 'over'
    | 'ball'
    | 'batsman'
    | 'bowler'
    | 'runs'
    | 'extras'
    | 'extraType'
    | 'isWicket'
    | 'wicketType'
  >
): Promise<CommentaryResult> {
  const fallback = generateFallbackCommentary(
    {
      batsman: ball.batsman,
      bowler: ball.bowler,
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
    },
    ball.seq
  );

  if (!isGeminiConfigured()) {
    return { text: fallback, source: 'fallback' };
  }

  const prompt = [
    'Generate exactly ONE short, vivid cricket commentary sentence (max 22 words) for this single delivery.',
    'Use ONLY the delivery JSON below. Do NOT invent player statistics, match totals, milestones, or prior events.',
    'Return plain text only without quotes.',
    JSON.stringify({
      over: `${ball.over}.${ball.ball}`,
      batsman: ball.batsman,
      bowler: ball.bowler,
      runsOffBat: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
    }),
  ].join('\n');

  const aiLine = await generateWithGemini({
    systemInstruction:
      'You are a concise, energetic cricket broadcaster. Never fabricate scores, career stats, or events not in the JSON.',
    prompt,
    temperature: 0.6,
    maxOutputTokens: 60,
  });

  if (!aiLine) {
    return { text: fallback, source: 'fallback' };
  }

  // Strip stray surrounding quotes/newlines to keep one clean line.
  const cleaned = aiLine.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return { text: fallback, source: 'fallback' };
  }

  return { text: cleaned.slice(0, 220), source: 'gemini' };
}

/**
 * Detached background updater: runs AFTER the ball has already been broadcast
 * over WebSocket so AI latency never delays live delivery.
 */
export function scheduleAsyncCommentaryUpdate(ball: Ball): void {
  if (!isGeminiConfigured()) {
    return;
  }

  setImmediate(() => {
    void updateBallCommentaryInBackground(ball);
  });
}

export async function updateBallCommentaryInBackground(
  ball: Ball
): Promise<CommentaryResult> {
  const result = await generateBallCommentary(ball);

  if (result.source === 'gemini') {
    try {
      await prisma.ball.update({
        where: { id: ball.id },
        data: { commentary: result.text },
      });

      const updatePayload = {
        matchId: ball.matchId,
        seq: ball.seq,
        commentary: result.text,
        source: result.source,
      };
      broadcastEvent(ball.matchId, 'commentary_update', updatePayload);
      broadcastEvent(ball.matchId, 'commentary', updatePayload);
    } catch {
      // Ball may have been cleared by an admin reset while AI was responding; ignore safely.
    }
  }

  return result;
}

