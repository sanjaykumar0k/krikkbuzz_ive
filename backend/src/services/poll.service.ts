import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';
import { broadcastEvent } from '../websocket/index.js';
import { awardXp, checkAndAwardAchievements } from './gamification.service.js';

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  percentage: number;
}

export interface MatchPoll {
  id: string;
  question: string;
  status: string;
  totalVotes: number;
  userVotedOption: string | null;
  options: PollOption[];
}

export async function ensureDefaultPollsForMatch(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, teamA: true, teamB: true },
  });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  const existing = await prisma.fanPoll.findMany({
    where: { matchId },
    select: { id: true },
  });
  if (existing.length > 0) return;

  await prisma.fanPoll.createMany({
    data: [
      {
        id: `${matchId}-winner`,
        matchId,
        question: `Who wins ${match.teamA} vs ${match.teamB} from here?`,
        options: [
          { id: match.teamA, label: match.teamA },
          { id: match.teamB, label: match.teamB },
        ],
        status: 'OPEN',
      },
      {
        id: `${matchId}-next-phase`,
        matchId,
        question: 'What happens in the next 3 overs?',
        options: [
          { id: 'big_runs', label: '30+ Runs Feast' },
          { id: 'wickets', label: '2+ Quick Wickets' },
          { id: 'balanced', label: 'Tight Battle (15-29)' },
        ],
        status: 'OPEN',
      },
    ],
    skipDuplicates: true,
  });
}

export async function getMatchPolls(
  matchId: string,
  userId?: string
): Promise<MatchPoll[]> {
  await ensureDefaultPollsForMatch(matchId);

  const polls = await prisma.fanPoll.findMany({
    where: { matchId },
    include: {
      votes: {
        select: { userId: true, selectedOption: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return polls.map((poll) => {
    const rawOptions = Array.isArray(poll.options)
      ? (poll.options as Array<{ id: string; label: string }>)
      : [];
    const counts = new Map<string, number>();
    for (const opt of rawOptions) counts.set(opt.id, 0);

    let userVotedOption: string | null = null;
    for (const vote of poll.votes) {
      counts.set(vote.selectedOption, (counts.get(vote.selectedOption) ?? 0) + 1);
      if (userId && vote.userId === userId) {
        userVotedOption = vote.selectedOption;
      }
    }

    const totalVotes = poll.votes.length;
    return {
      id: poll.id,
      question: poll.question,
      status: poll.status,
      totalVotes,
      userVotedOption,
      options: rawOptions.map((opt) => {
        const votes = counts.get(opt.id) ?? 0;
        return {
          id: opt.id,
          label: opt.label,
          votes,
          percentage: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0,
        };
      }),
    };
  });
}

export async function castPollVote(
  matchId: string,
  pollId: string,
  optionId: string,
  userId: string
): Promise<MatchPoll[]> {
  await ensureDefaultPollsForMatch(matchId);

  // Support both DB poll ID and shorthand 'match_winner' for backwards compatibility.
  const resolvedPollId = pollId === 'match_winner' ? `${matchId}-winner` : pollId;

  const poll = await prisma.fanPoll.findFirst({
    where: { id: resolvedPollId, matchId },
  });
  if (!poll) {
    throw new AppError(400, 'Invalid poll id', 'INVALID_POLL');
  }
  if (poll.status !== 'OPEN') {
    throw new AppError(409, 'This poll is closed', 'POLL_CLOSED');
  }

  const rawOptions = Array.isArray(poll.options)
    ? (poll.options as Array<{ id: string; label: string }>)
    : [];
  if (!rawOptions.some((opt) => opt.id === optionId)) {
    throw new AppError(400, 'Invalid poll option', 'INVALID_POLL_OPTION');
  }

  try {
    await prisma.fanPollVote.create({
      data: {
        pollId: poll.id,
        userId,
        selectedOption: optionId,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(
        409,
        'You have already voted in this poll.',
        'DUPLICATE_POLL_VOTE'
      );
    }
    throw err;
  }

  // Non-blocking XP & achievement evaluation.
  void awardXp(userId, 5)
    .then(() => checkAndAwardAchievements(userId, matchId))
    .catch(() => undefined);

  const updatedPolls = await getMatchPolls(matchId);
  broadcastEvent(matchId, 'poll_update', { matchId, polls: updatedPolls });

  return getMatchPolls(matchId, userId);
}
