import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart2, CheckCircle2, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { MatchPoll } from '@/lib/types';

export function FanPollsCard({
  matchId,
  livePolls,
}: {
  matchId: string;
  livePolls?: MatchPoll[] | null;
}) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const pollsQuery = useQuery({
    queryKey: ['polls', matchId],
    queryFn: () => api.getPolls(matchId),
    refetchInterval: 15_000,
  });

  const voteMutation = useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      api.votePoll(matchId, pollId, optionId),
    onSuccess: (data) => {
      queryClient.setQueryData(['polls', matchId], data);
      toast.success('Vote recorded! (+5 XP)');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.info('You have already voted in this poll.');
        return;
      }
      if (err instanceof ApiError && err.status === 401) {
        toast.error('Please login to vote in live polls.');
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not submit vote.');
    },
  });

  const basePolls = pollsQuery.data?.polls ?? [];
  const polls =
    livePolls && livePolls.length > 0
      ? livePolls.map((lp) => {
          const existing = basePolls.find((bp) => bp.id === lp.id);
          return {
            ...lp,
            userVotedOption: existing?.userVotedOption ?? lp.userVotedOption ?? null,
          };
        })
      : basePolls;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart2 className="h-4 w-4 text-brand-purple" aria-hidden="true" />
            Live Fan Polls
          </CardTitle>
          <Badge variant="info" className="text-[10px]">
            PostgreSQL Synced
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {polls.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">Loading polls…</p>
        ) : (
          polls.map((poll) => {
            const hasVoted = Boolean(poll.userVotedOption);
            return (
              <div
                key={poll.id}
                className="rounded-xl border border-white/[0.07] bg-navy-900/75 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                    {poll.question}
                  </p>
                  <span className="text-[10px] font-semibold text-[#94A3B8] tabular-nums shrink-0">
                    {poll.totalVotes} vote{poll.totalVotes === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const isPicked = poll.userVotedOption === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!user || hasVoted || voteMutation.isPending}
                        onClick={() => voteMutation.mutate({ pollId: poll.id, optionId: opt.id })}
                        className="relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-navy-850 px-3 py-2 text-left transition-colors hover:border-pitch-500/40 disabled:cursor-default"
                      >
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                            isPicked ? 'bg-pitch-500/25' : 'bg-brand-blue/15'
                          }`}
                          style={{ width: `${opt.percentage}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-white flex items-center gap-1.5">
                            {isPicked && <CheckCircle2 className="h-3.5 w-3.5 text-pitch-400" />}
                            {opt.label}
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {opt.percentage}% ({opt.votes})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!user && (
                  <p className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    <Link to="/login" className="text-pitch-400 hover:underline font-semibold">
                      Login
                    </Link>{' '}
                    to cast your vote (one vote per fan).
                  </p>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

