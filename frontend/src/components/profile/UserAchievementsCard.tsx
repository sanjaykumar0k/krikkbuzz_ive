import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, Lock, Sparkles, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export function UserAchievementsCard() {
  const achievementsQuery = useQuery({
    queryKey: ['my-achievements'],
    queryFn: () => api.getMyAchievements(),
    refetchInterval: 15_000,
  });

  if (achievementsQuery.isLoading) {
    return <Skeleton className="h-64 w-full rounded-3xl" />;
  }

  const data = achievementsQuery.data;
  if (!data) return null;

  const unlockedCount = data.badges.filter((b) => b.unlocked).length;

  return (
    <Card className="border-white/[0.08]">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-brand-purple" aria-hidden="true" />
            <CardTitle className="text-lg">Fan XP, Level &amp; Achievement Badges</CardTitle>
          </div>
          <Badge variant="info" className="gap-1 tabular-nums">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {unlockedCount}/{data.badges.length} Unlocked
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* XP & Level Progress */}
        <div className="rounded-2xl border border-pitch-500/25 bg-gradient-to-r from-pitch-500/[0.08] via-navy-900 to-brand-purple/[0.08] p-5 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Fan Level
              </p>
              <p className="text-3xl font-black text-white tabular-nums mt-0.5">
                Level {data.fanLevel}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Total Fan XP (separate from Prediction Points)
              </p>
              <p className="text-2xl font-black text-pitch-400 tabular-nums flex items-center sm:justify-end gap-1 mt-0.5">
                <Zap className="h-5 w-5" aria-hidden="true" />
                {data.xpPoints} XP
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <div className="h-2.5 w-full rounded-full bg-navy-950 overflow-hidden border border-white/[0.06]">
              <div
                className="h-full bg-gradient-to-r from-pitch-500 to-brand-blue transition-all duration-700"
                style={{ width: `${data.progressPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-[#94A3B8] tabular-nums">
              {data.currentLevelXp} / {data.nextLevelXp} XP to Level {data.fanLevel + 1}
            </p>
          </div>
        </div>

        {/* Separate Prediction Summary & Participation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="rounded-xl bg-navy-950/70 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Prediction Pts</p>
            <p className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
              {data.predictionSummary.totalPredictionPoints}
            </p>
          </div>
          <div className="rounded-xl bg-navy-950/70 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Success Rate</p>
            <p className="text-xl font-extrabold text-pitch-400 tabular-nums mt-0.5">
              {data.predictionSummary.successRate}%
            </p>
          </div>
          <div className="rounded-xl bg-navy-950/70 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Predictions</p>
            <p className="text-xl font-extrabold text-brand-blue tabular-nums mt-0.5">
              {data.predictionSummary.correctPredictions}/{data.predictionSummary.totalPredictions}
            </p>
          </div>
          <div className="rounded-xl bg-navy-950/70 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Fan Activity</p>
            <p className="text-xs font-bold text-slate-200 tabular-nums mt-1.5">
              {data.participation.chatMessages} chat · {data.participation.reactions} rx · {data.participation.pollVotes} polls
            </p>
          </div>
        </div>

        {/* All 7 Badges Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.badges.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-2xl border p-4 transition-all ${
                badge.unlocked
                  ? 'border-pitch-500/40 bg-pitch-500/[0.07]'
                  : 'border-white/[0.06] bg-navy-950/60 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl select-none" aria-hidden="true">
                    {badge.icon}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-white">{badge.name}</p>
                    <p className="text-[10px] font-semibold text-pitch-400 tabular-nums">
                      +{badge.xpReward} XP Reward
                    </p>
                  </div>
                </div>
                {badge.unlocked ? (
                  <CheckCircle2 className="h-4 w-4 text-pitch-400 shrink-0" aria-label="Unlocked" />
                ) : (
                  <Lock className="h-4 w-4 text-[#94A3B8]/60 shrink-0" aria-label="Locked" />
                )}
              </div>
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">{badge.description}</p>
              <p className="mt-1.5 text-[10px] text-[#94A3B8]">
                {badge.unlocked && badge.awardedAt
                  ? `Unlocked ${new Date(badge.awardedAt).toLocaleDateString()}`
                  : badge.requiredCondition}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

