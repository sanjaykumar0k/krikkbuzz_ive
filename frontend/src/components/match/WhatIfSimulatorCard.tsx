import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { WinProbabilityReport } from '@/lib/types';

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function sigmoid(x: number) {
  return 1 / (1 + Math.exp(-x));
}

export function WhatIfSimulatorCard({ report }: { report: WinProbabilityReport | undefined }) {
  const [targetRate, setTargetRate] = useState(9.5);
  const [extraWickets, setExtraWickets] = useState(1);

  if (!report) return null;

  const [ovWhole, ovPart] = report.remainingOvers.split('.').map(Number);
  const remainingBalls = Math.max(0, (ovWhole || 0) * 6 + (ovPart || 0));
  const simOvers = Math.min(4, remainingBalls / 6);
  const simRuns = Math.round(simOvers * targetRate);
  const simScore = report.currentScore + simRuns;
  const simWicketsLeft = Math.max(0, report.remainingWickets - extraWickets);

  const baselineProb = report.teamAProbability;
  const rateShift = (targetRate - 8.5) * (simOvers * 0.9);
  const wicketShift = -extraWickets * 5.5;
  const isTeamABatting = report.battingTeam === report.teamA;
  const battingDelta = rateShift + wicketShift;
  const simTeamAProb = Math.round(
    clamp(sigmoid((baselineProb - 50) / 18 + (isTeamABatting ? battingDelta : -battingDelta) / 22) * 100, 4, 96)
  );
  const simTeamBProb = 100 - simTeamAProb;
  const delta = simTeamAProb - Math.round(baselineProb);

  return (
    <Card className="border-pitch-400/25">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="flex items-center gap-2 text-base">
            <SlidersHorizontal className="h-4 w-4 text-pitch-400" />
            "What If?" Match Finish Simulator
          </CardTitle>
          <Badge variant="info" className="text-[10px]">
            Interactive Estimate
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between font-semibold text-slate-200">
              <span>Projected Run Rate (next {simOvers.toFixed(1)} ov)</span>
              <span className="text-pitch-300 tabular-nums">{targetRate.toFixed(1)} RPO</span>
            </div>
            <input
              type="range"
              min={4}
              max={16}
              step={0.5}
              value={targetRate}
              onChange={(e) => setTargetRate(Number(e.target.value))}
              className="w-full accent-[#FFAA00]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between font-semibold text-slate-200">
              <span>Wickets Lost in Next {simOvers.toFixed(1)} ov</span>
              <span className="text-rose-300 tabular-nums">{extraWickets} wkt(s)</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.min(4, report.remainingWickets)}
              step={1}
              value={Math.min(extraWickets, report.remainingWickets)}
              onChange={(e) => setExtraWickets(Number(e.target.value))}
              className="w-full accent-[#FF6B4A]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-navy-900/85 border border-slate-400/20 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Simulated Score</p>
            <p className="text-xl font-black text-white tabular-nums mt-0.5">
              {simScore}/{10 - simWicketsLeft}
            </p>
            <p className="text-[10px] text-pitch-300 tabular-nums">+{simRuns} runs</p>
          </div>
          <div className="rounded-xl bg-navy-900/85 border border-pitch-400/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{report.teamA}</p>
            <p className="text-xl font-black text-pitch-400 tabular-nums mt-0.5">{simTeamAProb}%</p>
            <p className="text-[10px] text-slate-300 tabular-nums">
              {delta >= 0 ? `+${delta}%` : `${delta}%`} vs now
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/85 border border-brand-blue/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{report.teamB}</p>
            <p className="text-xl font-black text-brand-blue tabular-nums mt-0.5">{simTeamBProb}%</p>
            <p className="text-[10px] text-slate-300 tabular-nums">{simWicketsLeft} wkts left</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

