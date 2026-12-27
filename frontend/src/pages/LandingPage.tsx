import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  BrainCircuit,
  MessageSquare,
  Mic,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const FEATURES = [
  {
    icon: Radio,
    title: 'Dual WebSocket Live Feed',
    desc: 'Sub-second delivery over Socket.IO and native /ws with sequence numbers and zero-gap reconnect replay.',
    to: '/live',
    accent: 'from-pitch-500/20 to-emerald-500/5 text-pitch-400 border-pitch-500/30',
  },
  {
    icon: Target,
    title: 'Over Prediction Arena',
    desc: 'Call 0–5, 6–10, or 11+ runs before ball 1 with live crowd consensus, form charts, streaks, and auto-scoring.',
    to: '/predictions',
    accent: 'from-amber-400/20 to-orange-500/5 text-amber-300 border-amber-400/30',
  },
  {
    icon: Bot,
    title: 'Ask Krikbuzz AI & Voice',
    desc: 'Type or speak questions into Ask Krikbuzz — answers come strictly from live PostgreSQL stats with zero hallucinations.',
    to: '/ask',
    accent: 'from-[#9E7BFF]/25 to-[#9E7BFF]/5 text-[#E2D6FF] border-[#9E7BFF]/45',
  },
  {
    icon: MessageSquare,
    title: 'Moderated Fan Zone',
    desc: 'Real-time stadium chat (5 msg/10s + AI moderation), persisted reactions, live polls, and top contributors.',
    to: '/fan-zone',
    accent: 'from-[#FF6B4A]/25 to-[#FF6B4A]/5 text-[#FFD2C6] border-[#FF6B4A]/45',
  },
  {
    icon: Trophy,
    title: 'Live Leaderboard',
    desc: 'Rankings recalculate automatically as overs finish and push straight to every connected screen.',
    to: '/leaderboard',
    accent: 'from-emerald-400/20 to-teal-500/5 text-emerald-300 border-emerald-400/30',
  },
  {
    icon: ShieldCheck,
    title: 'Admin Control Room',
    desc: 'Role-protected dashboard to start, pause, resume, reset, or step the continuous cricket simulator.',
    to: '/admin',
    accent: 'from-rose-400/20 to-pink-500/5 text-rose-300 border-rose-400/30',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Jump Straight Into Live Action',
    desc: 'Follow India vs Australia ball by ball with broadcast scoreboards, phase badges, and live commentary.',
  },
  {
    step: '02',
    title: 'Predict Overs & Build Streaks',
    desc: 'Read the over-by-over form guide, lock your bucket before ball 1, and climb the live leaderboard.',
  },
  {
    step: '03',
    title: 'Cheer Live & Ask the Match',
    desc: 'Drop unlimited messages in Fan Zone, send floating reactions, or ask verified match stats by voice.',
  },
];

export function LandingPage() {
  const matchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: api.getMatches,
    refetchInterval: 4000,
  });

  const fanZoneQuery = useQuery({
    queryKey: ['fanzone', 'demo'],
    queryFn: () => api.getFanZone('demo'),
    refetchInterval: 8000,
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', 'demo'],
    queryFn: () => api.getLeaderboard('demo'),
    refetchInterval: 10000,
  });

  const liveMatch =
    matchesQuery.data?.matches.find((m) => m.id === 'demo') ??
    matchesQuery.data?.matches[0];

  const topLeader = leaderboardQuery.data?.leaderboard[0] ?? null;
  const topThree = leaderboardQuery.data?.leaderboard.slice(0, 3) ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16 sm:space-y-24 pb-12">
      {/* Live Ticker Bar */}
      {liveMatch && (
        <div className="pt-5">
          <Link
            to="/live"
            className="group flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-navy-900/75 px-4 py-2.5 backdrop-blur-md transition-colors hover:border-pitch-500/40"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <Badge variant={liveMatch.status === 'LIVE' ? 'live' : 'warning'}>
                {liveMatch.status === 'LIVE' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse-live" />
                )}
                {liveMatch.status}
              </Badge>
              <span className="font-semibold text-white">{liveMatch.name}</span>
              <span className="text-slate-500 hidden sm:inline">•</span>
              <span className="font-display font-extrabold text-pitch-400 tabular-nums">
                {liveMatch.battingTeam} {liveMatch.currentScore}/{liveMatch.wickets}{' '}
                <span className="text-slate-400 font-semibold">
                  ({liveMatch.overs} ov)
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 group-hover:text-pitch-400 transition-colors">
              Watch Now
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </Link>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative pt-4 sm:pt-8 grid gap-10 lg:grid-cols-12 lg:items-center">
        <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-pitch-500/12 blur-[100px]" />
        <div className="pointer-events-none absolute top-12 right-0 h-80 w-80 rounded-full bg-sky-500/10 blur-[110px]" />

        <div className="relative lg:col-span-7 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" className="py-1 px-3">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Real-Time Cricket Match Centre
            </Badge>
            <Badge variant="info" className="py-1 px-3">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Powered by AI
            </Badge>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight text-white leading-[1.04]">
            Every Ball.{' '}
            <span className="bg-gradient-to-r from-pitch-400 via-emerald-300 to-cyan-300 bg-clip-text text-transparent">
              Every Moment.
            </span>{' '}
            Live.
          </h1>

          <p className="max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
            Experience cricket like never before with sub-second scores, live AI
            commentary, over predictions, unlimited fan chat, and grounded match
            intelligence.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/live">
              <Button size="lg" className="px-7">
                <Radio className="h-4 w-4" aria-hidden="true" />
                Watch Live Match
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link to="/predictions">
              <Button variant="secondary" size="lg">
                <Target className="h-4 w-4 text-pitch-400" aria-hidden="true" />
                Predict Overs
              </Button>
            </Link>
            <a href="#features">
              <Button variant="ghost" size="lg">
                Explore Features
              </Button>
            </a>
          </div>

          {/* Capability trust strip */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              Wicket Push Alerts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              Voice Ask AI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
              Offline PWA Scorecard
            </span>
          </div>
        </div>

        {/* Distinct Platform Hub Panel (keeps Home separate from Live Match Desk) */}
        <div className="relative lg:col-span-5">
          <div className="glass-card relative overflow-hidden rounded-3xl p-6 border border-white/[0.1] space-y-5">
            <div className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-pitch-500/18 blur-3xl" />

            <div className="relative flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-pitch-400">
                Matchday Hub
              </p>
              <Badge variant="info" className="text-[10px]">
                {matchesQuery.data?.matches.length ?? 0} Active
              </Badge>
            </div>

            {/* 2x2 Quick-Jump Destination Tiles */}
            <div className="relative grid grid-cols-2 gap-3">
              <Link
                to="/intelligence"
                className="group rounded-2xl border border-white/[0.08] bg-[#0D1117]/80 p-3.5 hover:border-sky-400/50 transition-colors"
              >
                <BrainCircuit className="h-5 w-5 text-sky-300 mb-2" aria-hidden="true" />
                <p className="font-display text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
                  AI Intel
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Win % &amp; Shot Map
                </p>
              </Link>
              <Link
                to="/analytics"
                className="group rounded-2xl border border-white/[0.08] bg-[#0D1117]/80 p-3.5 hover:border-indigo-400/50 transition-colors"
              >
                <BarChart3 className="h-5 w-5 text-indigo-300 mb-2" aria-hidden="true" />
                <p className="font-display text-sm font-bold text-white group-hover:text-indigo-300 transition-colors">
                  Player Battles
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Head-to-Head Stats
                </p>
              </Link>
              <Link
                to="/fan-zone"
                className="group rounded-2xl border border-white/[0.08] bg-[#0D1117]/80 p-3.5 hover:border-rose-400/50 transition-colors"
              >
                <MessageSquare className="h-5 w-5 text-rose-400 mb-2" aria-hidden="true" />
                <p className="font-display text-sm font-bold text-white group-hover:text-rose-300 transition-colors">
                  Fan Zone
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Live Chat &amp; Polls
                </p>
              </Link>
              <Link
                to="/ask"
                className="group rounded-2xl border border-white/[0.08] bg-[#0D1117]/80 p-3.5 hover:border-pitch-400/50 transition-colors"
              >
                <Bot className="h-5 w-5 text-pitch-400 mb-2" aria-hidden="true" />
                <p className="font-display text-sm font-bold text-white group-hover:text-pitch-400 transition-colors">
                  Ask Krikbuzz
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Verified Stats Q&amp;A
                </p>
              </Link>
            </div>

            {/* Compact Top 3 Predictor Podium Snapshot */}
            <div className="relative rounded-2xl border border-white/[0.08] bg-[#0D1117]/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  Top Predictors
                </span>
                <Link
                  to="/leaderboard"
                  className="text-[11px] font-semibold text-pitch-400 hover:text-pitch-300 inline-flex items-center gap-1"
                >
                  Standings
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              {topThree.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">
                  Be the first to climb the leaderboard!
                </p>
              ) : (
                <div className="space-y-1.5">
                  {topThree.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            'font-display font-black w-5 tabular-nums',
                            idx === 0
                              ? 'text-amber-300'
                              : idx === 1
                                ? 'text-slate-300'
                                : 'text-orange-400'
                          )}
                        >
                          #{entry.rank}
                        </span>
                        <span className="font-semibold text-white truncate">
                          {entry.username}
                        </span>
                      </span>
                      <span className="font-display font-extrabold text-pitch-400 tabular-nums shrink-0">
                        {entry.totalPoints} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live Pulse Metrics Bar */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Live platform metrics">
        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pitch-500/15 text-pitch-400">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-2xl font-extrabold text-white tabular-nums">
              {fanZoneQuery.data?.activeFans ?? 0}
            </p>
            <p className="text-xs text-slate-400">Watching Live</p>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-2xl font-extrabold text-white tabular-nums">
              {fanZoneQuery.data?.totalMessages ?? 0}
            </p>
            <p className="text-xs text-slate-400">Fan Messages</p>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg font-extrabold text-white truncate">
              {topLeader ? topLeader.username : 'Open'}
            </p>
            <p className="text-xs text-slate-400 tabular-nums">
              {topLeader ? `#1 · ${topLeader.totalPoints} pts` : 'Top Predictor'}
            </p>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Zap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-display text-2xl font-extrabold text-pitch-400 tabular-nums">
              &lt; 10ms
            </p>
            <p className="text-xs text-slate-400">WS Fan-Out Avg</p>
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section id="features" className="space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Badge variant="muted">Built for Speed &amp; Accuracy</Badge>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Everything a Modern Cricket Fan Needs
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            End-to-end architecture powered by PostgreSQL, dual WebSocket
            replay, Redis-ready pub/sub, and grounded AI.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => (
            <Link
              key={feat.title}
              to={feat.to}
              className="group glass-card rounded-2xl p-6 transition-all duration-200 hover:border-pitch-500/40 hover:-translate-y-1 flex flex-col justify-between"
            >
              <div>
                <div
                  className={cn(
                    'mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br border',
                    feat.accent
                  )}
                >
                  <feat.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-bold text-white group-hover:text-pitch-400 transition-colors">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 group-hover:text-pitch-400 transition-colors">
                Explore
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="glass-card rounded-3xl p-7 sm:p-10">
        <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
          <Badge variant="success">Simple to Start</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            How Krikbuzz Live Works
          </h2>
        </div>
        <div className="grid gap-8 md:grid-cols-3">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="relative rounded-2xl border border-white/[0.06] bg-navy-950/60 p-6 space-y-2.5"
            >
              <span className="font-display text-3xl font-extrabold bg-gradient-to-r from-pitch-400 to-cyan-300 bg-clip-text text-transparent">
                {item.step}
              </span>
              <h3 className="font-display text-lg font-bold text-white">
                {item.title}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-pitch-500/30 bg-gradient-to-br from-pitch-500/15 via-navy-900 to-sky-500/10 p-8 sm:p-12 text-center">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-pitch-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative max-w-2xl mx-auto space-y-5">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Ready for the Next Ball?
          </h2>
          <p className="text-sm sm:text-base text-slate-300">
            Create a free fan account to lock over predictions, climb the live
            leaderboard, and join the stadium roar.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link to="/signup">
              <Button size="lg" className="px-7">
                Create Free Account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link to="/live">
              <Button variant="outline" size="lg">
                Watch Live Now
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
