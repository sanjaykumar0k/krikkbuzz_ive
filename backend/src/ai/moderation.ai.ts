import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'gemini' | 'fallback';
}

const BLOCKED_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|shit|bitch|asshole|bastard|motherfucker|dickhead)\b/i,
  /\b(idiot|stupid|moron|loser|scum|trash)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|murder\s+you|hate\s+you)\b/i,
  /\b(slur|terrorist)\b/i,
];

function checkLocalSafetyFilter(text: string): ModerationResult {
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        reason: 'Message blocked due to abusive, hateful, or threatening language.',
        source: 'fallback',
      };
    }
  }
  return { allowed: true, source: 'fallback' };
}

/**
 * Moderate a fan chat message using Google Gemini API with a deterministic safety fallback.
 * Abusive, hateful, or threatening messages return { allowed: false } (mapped to HTTP 422).
 */
export async function moderateChatMessage(
  text: string
): Promise<ModerationResult> {
  // Fast deterministic pre-check blocks blatantly abusive terms immediately.
  const localCheck = checkLocalSafetyFilter(text);
  if (!localCheck.allowed) {
    return localCheck;
  }

  if (!isGeminiConfigured()) {
    return localCheck;
  }

  const prompt = [
    'Classify whether this live cricket fan chat message is safe to publish.',
    'Block messages containing abuse, hate speech, harassment, slurs, profanity, or threats of violence.',
    'Allow normal sports banter, cheering, team rivalry, and match opinions.',
    'Respond strictly as JSON: {"allowed": boolean, "reason": string}',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  const raw = await generateWithGemini({
    systemInstruction:
      'You are a strict, fair sports chat moderator. Output valid JSON only.',
    prompt,
    temperature: 0,
    maxOutputTokens: 80,
    responseMimeType: 'application/json',
  });

  if (!raw) {
    return localCheck;
  }

  try {
    const parsed = JSON.parse(raw) as { allowed?: unknown; reason?: unknown };
    if (typeof parsed.allowed === 'boolean') {
      if (!parsed.allowed) {
        return {
          allowed: false,
          reason:
            typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
              ? parsed.reason.trim()
              : 'Message blocked by AI moderation policy.',
          source: 'gemini',
        };
      }
      return { allowed: true, source: 'gemini' };
    }
  } catch {
    // Malformed JSON from LLM falls back safely to local filter result.
  }

  return localCheck;
}

