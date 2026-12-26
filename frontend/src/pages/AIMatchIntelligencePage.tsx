import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BrainCircuit,
  Crosshair,
  Flame,
  Gauge,
  Info,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { WinProbabilityWidget } from '@/components/match/WinProbabilityWidget';
import { WhatIfSimulatorCard } from '@/components/match/WhatIfSimulatorCard';
import { ShotMapSvg } from '@/components/match/ShotMapSvg';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { api } from '@/lib/api';
import type {
  MatchPredictionAnalyticsData,
  WinProbabilityReport,
} from '@/lib/types';

export function AIMatchIntelligencePage() {
  const matchId = 'demo';
  const queryClient = useQueryClient();
  const [inningsFilter, setInningsFilter] = useState<string>('all');
  const [batsmanFilter, setBatsmanFilter] = useState<string>('all');
  const [overFilter, setOverFilter] = useState<string>('all');

  const winProbQuery = useQuery({
    queryKey: ['win-probability', matchId],
    queryFn: () => api.getWinProbability(matchId),
    refetchInterval: 6_000,
  });

  const predictorQuery = useQuery({
    queryKey: ['prediction-analytics', matchId],
    queryFn: () => api.getPredictionAnalytics(matchId),
    refetchInterval: 8_000,
  });

  const shotMapQuery = useQuery({
    queryKey: ['shot-map', matchId, inningsFilter, batsmanFilter, overFilter],
    queryFn: () =>
      api.getShotMap(matchId, {
        innings: inningsFilter === 'all' ? undefined : Number(inningsFilter),
        batsman: batsmanFilter === 'all' ? undefined : batsmanFilter,
        over: overFilter === 'all' ? undefined : Number(overFilter),
      }),
    refetchInterval: 6_000,
  });

  const handleBall = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['shot-map', matchId] });
  }, [queryClient, matchId]);

  const handleWinProb = useCallback(
    (report: WinProbabilityReport) => {
      queryClient.setQueryData(['win-probability', matchId], report);
    },
    [queryClient, matchId]
  );

  const handlePrediction = useCallback(
    (analytics: MatchPredictionAnalyticsData) => {
      queryClient.setQueryData(['prediction-analytics', matchId], analytics);
    },
    [queryClient, matchId]
  );

  const { connectionState } = useMatchSocket({
    matchId,
    onBall: handleBall,
    onWinProbability: handleWinProb,
    onMatchPrediction: handlePrediction,
  });

  const predictor = predictorQuery.data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Neural Telemetry Command Header */}
      <div className="page-hero-violet rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#9E7BFF]/50 bg-[#9E7BFF]/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E2D6FF]">
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            AI Match Intelligence · Neural Deck
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Win Probability, Predictor &amp; Shot Map
          </h1>
          <p className="text-sm text-slate-300">
            Statistical models powered by live PostgreSQL delivery data — all estimates clearly labeled.
          </p>
        </div>
        <Badge variant={connectionState === 'live' ? 'success' : 'info'} className="self-start sm:self-auto">
          {connectionState === 'live' ? 'Live Sync Active' : 'Syncing…'}
        </Badge>
      </div>

      {/* Win Probability Engine */}
      {winProbQuery.isLoading ? (
        <Skeleton className="h-80 w-full rounded-2xl" />
      ) : (
        <>
          <WinProbabilityWidget report={winProbQuery.data} />
          <WhatIfSimulatorCard report={winProbQuery.data} />
        </>
      )}

      {/* AI Match Predictor Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-pitch-400" aria-hidden="true" />
            AI Match Predictor
          </h2>
          <Badge variant="info" className="gap-1 text-[11px]">
            <Info className="h-3 w-3" aria-hidden="true" />
            Estimated Statistical Model
          </Badge>
        </div>

        {predictorQuery.isLoading || !predictor ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Expected Final Score */}
              <Card className="border-pitch-500/20">
                <CardContent className="p-5 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Expected Final Score
                  </p>
                  <p className="text-3xl font-black text-pitch-400 tabular-nums">
                    {predictor.expectedFinalScore.predicted}
                  </p>
                  <p className="text-xs text-slate-300 tabular-nums">
                    Range: <span className="font-bold">{predictor.expectedFinalScore.low}–{predictor.expectedFinalScore.high}</span>
                  </p>
                  <p className="text-[11px] text-[#94A3B8] tabular-nums">
                    Now {predictor.expectedFinalScore.currentScore} ({predictor.expectedFinalScore.overs} ov)
                  </p>
                </CardContent>
              </Card>

              {/* Next Over Prediction */}
              <Card className="border-brand-blue/20">
                <CardContent className="p-5 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Next Over (Ov {predictor.nextOverPrediction.over + 1})
                  </p>
                  <p className="text-3xl font-black text-brand-blue tabular-nums">
                    {predictor.nextOverPrediction.expectedRuns} <span className="text-base font-bold text-[#94A3B8]">runs</span>
                  </p>
                  <p className="text-xs text-slate-300 tabular-nums">
                    Range: {predictor.nextOverPrediction.low}–{predictor.nextOverPrediction.high} · Bucket{' '}
                    <span className="font-bold text-white">{predictor.nextOverPrediction.bucket}</span>
                  </p>
                  <p className="text-[11px] text-brand-blue font-semibold tabular-nums">
                    Confidence: {predictor.nextOverPrediction.confidence}%
                  </p>
                </CardContent>
              </Card>

              {/* Batting Momentum */}
              <Card className="border-brand-purple/20">
                <CardContent className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Batting Momentum
                    </p>
                    <Flame className="h-4 w-4 text-brand-purple" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-black text-brand-purple">
                    {predictor.insights.battingMomentum}
                  </p>
                  <p className="text-xs text-slate-300 tabular-nums">
                    Last 12 balls: {predictor.insights.last12Runs} runs · {predictor.insights.last12Boundaries} bdry
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Trend: <span className="text-white font-semibold">{predictor.insights.scoringTrend}</span>
                  </p>
                </CardContent>
              </Card>

              {/* Bowling Pressure */}
              <Card>
                <CardContent className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Bowling Pressure
                    </p>
                    <Gauge className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  </div>
                  <p className="text-3xl font-black text-amber-300">
                    {predictor.insights.bowlingPressure}
                  </p>
                  <p className="text-xs text-slate-300 tabular-nums">
                    Last 12 balls: {predictor.insights.last12Wickets} wkt(s)
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Innings {predictor.innings} · Over {predictor.over + 1}
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-pitch-400" aria-hidden="true" />
                    Key Outcome Factors
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {predictor.matchOutcome.factors.map((f, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-xl bg-navy-900/75 border border-white/[0.06] px-3 py-2 text-xs text-slate-200"
                    >
                      <Activity className="h-3.5 w-3.5 text-pitch-400 shrink-0 mt-0.5" aria-hidden="true" />
                      {f}
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-brand-blue" aria-hidden="true" />
                    Match Insights &amp; Situations
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {predictor.insights.keySituations.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-xl bg-navy-900/75 border border-white/[0.06] px-3 py-2 text-xs text-slate-200"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brand-blue shrink-0 mt-0.5" aria-hidden="true" />
                      {s}
                    </div>
                  ))}
                  <p className="text-[11px] text-[#94A3B8] pt-1">{predictor.disclaimer}</p>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>

      {/* Interactive Cricket Shot Map */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Crosshair className="h-5 w-5 text-pitch-400" aria-hidden="true" />
                Interactive Cricket Shot Map
              </CardTitle>
              <p className="text-xs text-[#94A3B8] mt-1">
                10 field regions with boundary &amp; six markers. Clearly labeled simulated coordinates for demo deliveries.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter shot map by innings"
                value={inningsFilter}
                onChange={(e) => setInningsFilter(e.target.value)}
                className="rounded-xl border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-pitch-500"
              >
                <option value="all">All Innings</option>
                <option value="1">1st Innings</option>
                <option value="2">2nd Innings</option>
              </select>

              <select
                aria-label="Filter shot map by batsman"
                value={batsmanFilter}
                onChange={(e) => setBatsmanFilter(e.target.value)}
                className="rounded-xl border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-pitch-500"
              >
                <option value="all">All Batters</option>
                {(shotMapQuery.data?.availableBatters ?? []).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter shot map by over"
                value={overFilter}
                onChange={(e) => setOverFilter(e.target.value)}
                className="rounded-xl border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-pitch-500"
              >
                <option value="all">All Overs</option>
                {(shotMapQuery.data?.availableOvers ?? []).map((o) => (
                  <option key={o} value={String(o)}>
                    Over {o + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {shotMapQuery.data && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="rounded-xl bg-navy-900/80 border border-white/[0.06] p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Total Shots</p>
                <p className="text-xl font-extrabold text-white tabular-nums">{shotMapQuery.data.totalShots}</p>
              </div>
              <div className="rounded-xl bg-navy-900/80 border border-white/[0.06] p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Runs Mapped</p>
                <p className="text-xl font-extrabold text-pitch-400 tabular-nums">{shotMapQuery.data.totalRuns}</p>
              </div>
              <div className="rounded-xl bg-navy-900/80 border border-white/[0.06] p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Fours</p>
                <p className="text-xl font-extrabold text-brand-blue tabular-nums">{shotMapQuery.data.totalFours}</p>
              </div>
              <div className="rounded-xl bg-navy-900/80 border border-white/[0.06] p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Sixes</p>
                <p className="text-xl font-extrabold text-brand-purple tabular-nums">{shotMapQuery.data.totalSixes}</p>
              </div>
            </div>
          )}
          <ShotMapSvg data={shotMapQuery.data} />
        </CardContent>
      </Card>
    </div>
  );
}

