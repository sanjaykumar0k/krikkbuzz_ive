import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Award, Calendar, Flag, MapPin, ShieldAlert, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';

export function PublicProfilePage() {
  const { id } = useParams();
  const profileQuery = useQuery({
    queryKey: ['public-profile', id],
    queryFn: () => api.getPublicProfile(id!),
    enabled: Boolean(id),
  });

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    );
  }

  const user = profileQuery.data?.user;
  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-4">
        <ShieldAlert className="h-10 w-10 text-rose-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Profile Not Found</h1>
        <Link to="/leaderboard">
          <Button variant="outline">Back to Leaderboard</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8 space-y-5">
      <Link to="/leaderboard" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Leaderboard
      </Link>

      <Card className="rounded-3xl overflow-hidden">
        <CardContent className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-5">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="h-20 w-20 rounded-2xl object-cover ring-2 ring-pitch-400/50"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFC947] to-[#FF6B4A] text-2xl font-black text-[#170E02]">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl font-extrabold text-white">{user.name}</h1>
                <Badge variant={user.role === 'ADMIN' ? 'warning' : 'success'}>
                  {user.role}
                </Badge>
                {user.isSuspended && <Badge variant="danger">Suspended</Badge>}
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                {user.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand-blue" />
                    {user.location}
                  </span>
                )}
                {user.favoriteTeam && (
                  <span className="inline-flex items-center gap-1">
                    <Flag className="h-3.5 w-3.5 text-pitch-400" />
                    {user.favoriteTeam}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Joined {new Date(user.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>

          {user.bio && (
            <p className="text-sm text-slate-200 leading-relaxed rounded-2xl bg-navy-900/70 border border-white/[0.06] p-4">
              {user.bio}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-navy-900/80 border border-slate-400/15 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Level</p>
              <p className="text-xl font-black text-white tabular-nums mt-0.5">{user.fanLevel}</p>
            </div>
            <div className="rounded-xl bg-navy-900/80 border border-slate-400/15 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Fan XP</p>
              <p className="text-xl font-black text-pitch-400 tabular-nums mt-0.5 flex items-center justify-center gap-1">
                <Zap className="h-4 w-4" />
                {user.xpPoints}
              </p>
            </div>
            <div className="rounded-xl bg-navy-900/80 border border-slate-400/15 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Predictions</p>
              <p className="text-xl font-black text-brand-blue tabular-nums mt-0.5">
                {user.stats.totalPredictions}
              </p>
            </div>
            <div className="rounded-xl bg-navy-900/80 border border-slate-400/15 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Chat Msgs</p>
              <p className="text-xl font-black text-brand-purple tabular-nums mt-0.5">
                {user.stats.totalChatMessages}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4 text-pitch-400" />
            Unlocked Achievement Badges
          </CardTitle>
          <Badge variant="info">{user.badges.length}</Badge>
        </CardHeader>
        <CardContent>
          {user.badges.length === 0 ? (
            <p className="text-xs text-slate-400">No badges unlocked yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {user.badges.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-pitch-400/30 bg-pitch-500/[0.08] p-3.5 flex items-start gap-3"
                >
                  <span className="text-2xl">{b.icon}</span>
                  <div>
                    <p className="text-sm font-bold text-white">{b.name}</p>
                    <p className="text-xs text-slate-300 mt-0.5">{b.description}</p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Unlocked {new Date(b.awardedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

