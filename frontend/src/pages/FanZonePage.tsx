import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Medal,
  MessageSquare,
  Radio,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { FanChatPanel } from '@/components/match/FanChatPanel';
import { FanPollsCard } from '@/components/match/FanPollsCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import type { ChatMessage, FanReactionEvent, MatchPoll } from '@/lib/types';
import { cn, getBallBadgeClass, getBallLabel } from '@/lib/utils';

const REACTION_OPTIONS = [
  { emoji: '🔥', label: 'Boundary!' },
  { emoji: '😮', label: 'Wicket!' },
  { emoji: '🚀', label: 'Six!' },
  { emoji: '❤️', label: 'Great Shot!' },
  { emoji: '👏', label: 'Brilliant Bowling!' },
] as const;

interface FloatingReaction {
  id: string;
  emoji: string;
  leftPct: number;
}

export function FanZonePage() {
  const matchId = 'demo';
  const queryClient = useQueryClient();

  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [livePolls, setLivePolls] = useState<MatchPoll[] | null>(null);
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({});
  const [floating, setFloating] = useState<FloatingReaction[]>([]);

  const fanZoneQuery = useQuery({
    queryKey: ['fanzone', matchId],
    queryFn: () => api.getFanZone(matchId),
    refetchInterval: 6000,
  });

  useEffect(() => {
    if (fanZoneQuery.data?.reactions) {
      setReactionCounts((prev) => ({
        ...fanZoneQuery.data.reactions,
        ...prev,
      }));
    }
  }, [fanZoneQuery.data?.reactions]);

  const spawnFloatingEmoji = useCallback((id: string, emoji: string) => {
    const leftPct = 10 + Math.random() * 80;
    setFloating((prev) => [...prev.slice(-14), { id, emoji, leftPct }]);
    setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1700);
  }, []);

  const handleChatMessage = useCallback(
    (message: ChatMessage) => {
      setLiveMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      void queryClient.invalidateQueries({ queryKey: ['fanzone', matchId] });
    },
    [matchId, queryClient]
  );

  const handleReaction = useCallback(
    (event: FanReactionEvent) => {
      setReactionCounts(event.counts);
      spawnFloatingEmoji(event.id, event.emoji);
    },
    [spawnFloatingEmoji]
  );

  const { connectionState } = useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: () => {
      void queryClient.invalidateQueries({ queryKey: ['fanzone', matchId] });
    },
    onChatMessage: handleChatMessage,
    onFanReaction: handleReaction,
    onPollUpdate: (polls) => setLivePolls(polls),
  });

  const reactMutation = useMutation({
    mutationFn: (emoji: string) => api.sendReaction(matchId, emoji),
    onError: (err) => {
      if (err instanceof ApiError && err.status === 429) {
        toast.error(err.message);
      }
    },
  });

  const summary = fanZoneQuery.data;
  const match = summary?.match;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Stadium Atmosphere Hero */}
      <section className="page-hero-coral relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-pitch-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-sky-500/12 blur-3xl" />

        {/* Floating live stadium reaction bubbles */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 overflow-hidden" aria-hidden="true">
          {floating.map((item) => (
            <span
              key={item.id}
              className="absolute bottom-2 text-2xl sm:text-3xl animate-float-up select-none"
              style={{ left: `${item.leftPct}%` }}
            >
              {item.emoji}
            </span>
          ))}
        </div>

        <div className="relative space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Stadium Hub
                </Badge>
                <Badge variant={connectionState === 'live' ? 'live' : 'muted'}>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      connectionState === 'live'
                        ? 'bg-rose-400 animate-pulse-live'
                        : 'bg-slate-400'
                    )}
                  />
                  {connectionState === 'live' ? 'Realtime On' : connectionState}
                </Badge>
                <Badge variant="info">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  AI Moderated
                </Badge>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Fan Zone
              </h1>
              <p className="text-sm text-slate-300">
                React to every boundary in real time, join the moderated fan chat,
                and vote in live match polls with fellow supporters.
              </p>
            </div>

            {match && (
              <Link
                to="/live"
                className="group rounded-2xl border border-white/[0.08] bg-navy-950/75 px-4 py-3.5 transition-colors hover:border-pitch-500/40"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-pitch-400">
                      ● {match.name}
                    </p>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                      {match.battingTeam} {match.currentScore}/{match.wickets}{' '}
                      <span className="text-xs font-semibold text-slate-400">
                        ({match.overs} ov)
                      </span>
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-pitch-400 transition-colors" aria-hidden="true" />
                </div>
                {match.lastSixBalls.length > 0 && (
                  <div className="mt-2.5 flex items-center gap-1.5">
                    {match.lastSixBalls.slice(-6).map((b) => (
                      <span
                        key={b.seq}
                        className={cn(
                          'inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full border px-1.5 text-[10px] font-bold tabular-nums',
                          getBallBadgeClass(b)
                        )}
                      >
                        {getBallLabel(b)}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            )}
          </div>

          {/* Live stats + interactive reaction hype bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/[0.07]">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <Users className="h-4 w-4 text-pitch-400" aria-hidden="true" />
                <strong className="text-white tabular-nums">
                  {summary?.activeFans ?? 0}
                </strong>{' '}
                online
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <Radio className="h-4 w-4 text-sky-300" aria-hidden="true" />
                <strong className="text-white tabular-nums">
                  {summary?.totalMessages ?? 0}
                </strong>{' '}
                messages
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Live stadium reactions">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1 hidden sm:inline">
                Hype
              </span>
              {REACTION_OPTIONS.map(({ emoji, label }) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => reactMutation.mutate(emoji)}
                  aria-label={`Send ${label} reaction`}
                  title={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-navy-700 bg-navy-900/90 px-3 py-1.5 text-xs font-semibold text-white hover:border-pitch-500/60 hover:bg-navy-800 active:scale-95 transition-all"
                >
                  <span className="text-sm">{emoji}</span>
                  <span className="hidden md:inline text-[11px] text-slate-200">{label}</span>
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    {reactionCounts[emoji] ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Split Command Center */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7">
          <FanChatPanel
            matchId={matchId}
            liveMessages={liveMessages}
            heightClass="h-[580px]"
          />
        </div>
        <div className="lg:col-span-5">
          <FanPollsCard matchId={matchId} livePolls={livePolls} />
        </div>
      </div>

      {/* Community Spotlight Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Medal className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <CardTitle>Top Fan Contributors</CardTitle>
            </div>
            <Badge variant="warning">This Match</Badge>
          </CardHeader>
          <CardContent>
            {!summary?.topContributors.length ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No contributors yet — send the first message in Live Fan Chat!
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {summary.topContributors.map((person, idx) => (
                  <div
                    key={person.userId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-navy-900/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'font-display text-sm font-extrabold tabular-nums w-5 text-center',
                          idx === 0
                            ? 'text-amber-300'
                            : idx === 1
                              ? 'text-slate-300'
                              : idx === 2
                                ? 'text-orange-400'
                                : 'text-slate-500'
                        )}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {person.name}
                        </p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wide">
                          {person.role}
                        </p>
                      </div>
                    </div>
                    <Badge variant="success" className="tabular-nums shrink-0">
                      {person.messageCount} msgs
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-pitch-400" aria-hidden="true" />
              <CardTitle>Fair Play & AI Guardrails</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-slate-300">
            <div className="flex items-start gap-2.5 rounded-xl bg-navy-900/70 border border-white/[0.06] p-3">
              <ShieldCheck className="h-4 w-4 text-pitch-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong className="text-white">AI Chat Moderation:</strong> Abusive,
                hateful, or threatening messages are blocked with HTTP 422 and never
                saved.
              </p>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl bg-navy-900/70 border border-white/[0.06] p-3">
              <Zap className="h-4 w-4 text-pitch-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong className="text-white">Fair-Play Rate Limit:</strong>{' '}
                Up to 5 messages per 10 seconds per fan to keep live commentary
                readable for everyone.
              </p>
            </div>
            <div className="pt-1">
              <Link to="/predictions">
                <Button variant="outline" size="sm" className="w-full">
                  Try Over Prediction Arena
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
