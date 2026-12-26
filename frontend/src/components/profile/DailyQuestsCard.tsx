import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Flame } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';

export function DailyQuestsCard() {
  const query = useQuery({
    queryKey: ['my-achievements'],
    queryFn: api.getMyAchievements,
    refetchInterval: 15_000,
  });

  const data = query.data;
  if (!data) return null;

  const quests = [
    {
      id: 'q-pred',
      label: 'Make 3 Match Predictions',
      current: data.predictionSummary.totalPredictions,
      target: 3,
      reward: '+10 XP each',
    },
    {
      id: 'q-chat',
      label: 'Send 2 Fan Zone Messages',
      current: data.participation.chatMessages,
      target: 2,
      reward: '+5 XP each',
    },
    {
      id: 'q-poll',
      label: 'Vote in 1 Live Poll',
      current: data.participation.pollVotes,
      target: 1,
      reward: '+5 XP',
    },
    {
      id: 'q-rx',
      label: 'Drop 3 Live Stadium Reactions',
      current: data.participation.reactions,
      target: 3,
      reward: '+2 XP each',
    },
  ];

  const completed = quests.filter((q) => q.current >= q.target).length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Flame className="h-4 w-4 text-pitch-400" />
          Fan Quests &amp; Activity Progress
        </CardTitle>
        <Badge variant={completed === quests.length ? 'success' : 'info'}>
          {completed}/{quests.length} Completed
        </Badge>
      </CardHeader>
      <CardContent className="grid sm:grid-cols-2 gap-3">
        {quests.map((q) => {
          const pct = Math.min(100, Math.round((q.current / q.target) * 100));
          const done = q.current >= q.target;
          return (
            <div
              key={q.id}
              className={`rounded-xl border p-3.5 space-y-2 ${
                done
                  ? 'border-pitch-400/40 bg-pitch-500/[0.08]'
                  : 'border-white/[0.07] bg-navy-900/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  {done && <CheckCircle2 className="h-3.5 w-3.5 text-pitch-400" />}
                  {q.label}
                </span>
                <span className="text-[10px] font-semibold text-pitch-300 tabular-nums shrink-0">
                  {Math.min(q.current, q.target)}/{q.target}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-navy-950 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FFC947] to-[#FF6B4A] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">{q.reward}</p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

