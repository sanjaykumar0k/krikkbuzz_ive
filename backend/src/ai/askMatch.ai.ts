import type { VerifiedMatchStats } from '../services/ask.service.js';
import { generateWithGemini, isGeminiConfigured } from './geminiClient.js';

const UNAVAILABLE_ANSWER =
  'That information is not available in the current verified match data.';

/**
 * Deterministic grounded fallback answerer using ONLY verified PostgreSQL match statistics.
 * Never fabricates numbers and explicitly refuses unsupported questions.
 */
export function answerMatchQuestionFallback(
  question: string,
  stats: VerifiedMatchStats
): string {
  const q = question.toLowerCase();

  // Reject clearly external/future/general-knowledge questions immediately.
  if (
    q.includes('world cup') ||
    q.includes('career') ||
    q.includes('all-time') ||
    q.includes('next match') ||
    q.includes('who will win') ||
    q.includes('predict') ||
    q.includes('weather') ||
    q.includes('ticket')
  ) {
    return UNAVAILABLE_ANSWER;
  }

  if (
    q.includes('win') && q.includes('probab') ||
    q.includes('winning chance') ||
    q.includes('chances of winning')
  ) {
    const wp = stats.estimatedWinProbability;
    return `Estimated statistical prediction (not guaranteed): ${wp.teamA} ${wp.teamAProbability}% vs ${wp.teamB} ${wp.teamBProbability}%. ${wp.situation}`;
  }

  if (q.includes('economical') || q.includes('best economy')) {
    const bowlers = stats.bowlerStats.filter((b) => b.legalBalls > 0);
    if (bowlers.length === 0) return UNAVAILABLE_ANSWER;
    const best = [...bowlers].sort(
      (a, b) => a.runsConceded / a.legalBalls - b.runsConceded / b.legalBalls
    )[0];
    const econ = ((best.runsConceded / best.legalBalls) * 6).toFixed(2);
    return `${best.name} is the most economical bowler so far with an economy of ${econ} (${best.runsConceded} runs in ${best.overs} overs, ${best.wickets} wicket${best.wickets === 1 ? '' : 's'}).`;
  }

  if (q.includes('last over') || q.includes('previous over')) {
    if (!stats.lastOverSummary) return UNAVAILABLE_ANSWER;
    const lo = stats.lastOverSummary;
    return `In over ${lo.over + 1}, ${stats.battingTeam} scored ${lo.runs} run${lo.runs === 1 ? '' : 's'} with ${lo.wickets} wicket${lo.wickets === 1 ? '' : 's'} (${lo.ballsCount} legal ball${lo.ballsCount === 1 ? '' : 's'}).`;
  }

  if (q.includes('required') || q.includes('need to win') || q.includes('runs needed')) {
    if (stats.runsRequired === null || stats.targetScore === null) {
      return 'Runs required is not available yet because the first innings is still in progress (no target set).';
    }
    return `${stats.battingTeam} require ${stats.runsRequired} more run${stats.runsRequired === 1 ? '' : 's'} to reach the target of ${stats.targetScore}.`;
  }

  if (q.includes('performing better') || q.includes('better batsman')) {
    if (stats.batsmanStats.length < 2) {
      const top = stats.batsmanStats[0];
      return top
        ? `${top.name} leads with ${top.runs} runs off ${top.balls} balls.`
        : UNAVAILABLE_ANSWER;
    }
    const [b1, b2] = stats.batsmanStats;
    const sr1 = b1.balls > 0 ? ((b1.runs / b1.balls) * 100).toFixed(1) : '0.0';
    const sr2 = b2.balls > 0 ? ((b2.runs / b2.balls) * 100).toFixed(1) : '0.0';
    return `${b1.name} leads the innings with ${b1.runs} off ${b1.balls} (SR ${sr1}), ahead of ${b2.name} with ${b2.runs} off ${b2.balls} (SR ${sr2}).`;
  }

  if (q.includes('partnership')) {
    if (!stats.partnership) {
      return UNAVAILABLE_ANSWER;
    }
    return `The current partnership is ${stats.partnership.runs} runs off ${stats.partnership.balls} legal balls between ${stats.partnership.batters.join(' and ')}.`;
  }

  if (
    q.includes('top scorer') ||
    q.includes('highest scorer') ||
    q.includes('most runs')
  ) {
    const top = stats.batsmanStats[0];
    if (!top) {
      return UNAVAILABLE_ANSWER;
    }
    return `${top.name} is the top scorer in the current innings with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes).`;
  }

  if (q.includes('wicket')) {
    return `${stats.battingTeam} have lost ${stats.wickets} wicket${stats.wickets === 1 ? '' : 's'} so far in innings ${stats.currentInnings}.`;
  }

  if (q.includes('required run rate') || q.includes('rrr')) {
    if (stats.requiredRunRate === null || stats.targetScore === null) {
      return 'Required run rate is not available because this is the first innings (no target has been set yet).';
    }
    return `The required run rate is ${stats.requiredRunRate.toFixed(2)} to chase the target of ${stats.targetScore}.`;
  }

  if (q.includes('run rate') || q.includes('crr')) {
    return `The current run rate is ${stats.runRate.toFixed(2)} (${stats.score}/${stats.wickets} in ${stats.overs} overs).`;
  }

  if (q.includes('target')) {
    if (stats.targetScore === null) {
      return 'A target score is not available yet because the first innings is still in progress.';
    }
    return `The target score is ${stats.targetScore}. ${stats.battingTeam} are currently ${stats.score}/${stats.wickets} (${stats.overs} overs).`;
  }

  if (
    q.includes('currently batting') ||
    q.includes('who is batting') ||
    q.includes('batsmen') ||
    q.includes('at the crease') ||
    q.includes('crease')
  ) {
    if (!stats.striker && !stats.nonStriker) {
      return UNAVAILABLE_ANSWER;
    }
    return `Currently batting: ${stats.striker ?? 'Unknown'} (striker) and ${stats.nonStriker ?? 'Unknown'} (non-striker) against ${stats.currentBowler ?? 'the bowling attack'}.`;
  }

  if (q.includes('bowler') || q.includes('bowling')) {
    if (!stats.currentBowler) {
      return UNAVAILABLE_ANSWER;
    }
    return `${stats.currentBowler} is currently bowling for ${stats.bowlingTeam}.`;
  }

  if (q.includes('boundar') || q.includes('four') || q.includes('six')) {
    const leader = [...stats.batsmanStats].sort(
      (a, b) => b.fours + b.sixes - (a.fours + a.sixes)
    )[0];
    if (!leader || leader.fours + leader.sixes === 0) {
      return 'No boundaries have been recorded yet in this innings.';
    }
    return `There have been ${stats.totalBoundaries} boundaries (${stats.totalFours} fours, ${stats.totalSixes} sixes). ${leader.name} leads with ${leader.fours + leader.sixes} (${leader.fours} fours, ${leader.sixes} sixes).`;
  }

  // Check if user asked about the team that batted in 1st innings
  if (
    stats.currentInnings === 2 &&
    stats.firstInningsScore !== null &&
    q.includes(stats.bowlingTeam.toLowerCase())
  ) {
    return `${stats.bowlingTeam} scored ${stats.firstInningsScore}/${stats.firstInningsWickets ?? 0} in ${stats.firstInningsOvers ?? '20.0'} overs during the first innings.`;
  }

  if (
    q.includes('score') ||
    q.includes(stats.battingTeam.toLowerCase()) ||
    q.includes('how many runs') ||
    q.includes('overs')
  ) {
    return `${stats.battingTeam} are currently ${stats.score}/${stats.wickets} after ${stats.overs} overs (run rate: ${stats.runRate.toFixed(2)}).`;
  }

  return UNAVAILABLE_ANSWER;
}

/**
 * Grounded Ask the Match assistant powered by Google Gemini API.
 * Strictly instructs Gemini to answer ONLY from verified PostgreSQL match statistics.
 */
export async function answerMatchQuestionWithAI(
  question: string,
  stats: VerifiedMatchStats
): Promise<string> {
  if (!isGeminiConfigured()) {
    return answerMatchQuestionFallback(question, stats);
  }

  const systemInstruction = [
    'You are the Krikbuzz Live Match Stats Assistant.',
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using the verified JSON match statistics provided by the user.',
    '2. NEVER use general cricket knowledge, career statistics, historical records, or future predictions.',
    '3. NEVER invent, estimate, or alter any numerical statistic.',
    '4. Clearly distinguish verified scoreboard facts from statistical estimates (label estimatedWinProbability as an estimate, not guaranteed).',
    `5. If the answer cannot be directly derived from the provided JSON, respond exactly with: "${UNAVAILABLE_ANSWER}"`,
    '6. Keep answers concise (1 to 2 sentences).',
  ].join('\n');

  const prompt = [
    'Verified match statistics (PostgreSQL):',
    JSON.stringify(stats),
    '',
    `Fan question: ${question}`,
  ].join('\n');

  const aiAnswer = await generateWithGemini({
    systemInstruction,
    prompt,
    temperature: 0.1,
    maxOutputTokens: 160,
  });

  if (!aiAnswer) {
    return answerMatchQuestionFallback(question, stats);
  }

  return aiAnswer;
}

