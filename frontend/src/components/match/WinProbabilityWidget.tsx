import { BrainCircuit, Info, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { WinProbabilityReport } from '@/lib/types';

export function WinProbabilityWidget({
  report,
  compact = false,
}: {
  report: WinProbabilityReport | null | undefined;
  compact?: boolean;
}) {
  if (!report) {
    return (
      <div className="rounded-2xl border border-white/[0.07] bg-navy-850/90 p-4 animate-pulse">
        <div className="h-4 w-40 rounded bg-navy-700 mb-3" />
        <div className="h-3 w-full rounded-full bg-navy-700" />
      </div>
    );
  }

  const teamAPct = Math.round(report.teamAProbability);
  const teamBPct = Math.round(report.teamBProbability);
  const history = report.history ?? [];

  // SVG timeline geometry
  const width = 480;
  const height = 140;
  const padX = 16;
  const padY = 16;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const toX = (idx: number) =>
    history.length <= 1 ? padX + plotW / 2 : padX + (idx / (history.length - 1)) * plotW;
  const toY = (pct: number) => padY + ((100 - pct) / 100) * plotH;

  const pathTeamA = history
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.teamAProbability).toFixed(1)}`)
    .join(' ');

  const areaTeamA =
    history.length >= 2
      ? `${pathTeamA} L ${toX(history.length - 1).toFixed(1)} ${(height - padY).toFixed(1)} L ${toX(0).toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : '';

  if (compact) {
    return (
      <div className="h-full rounded-2xl border border-slate-400/20 bg-navy-850/95 px-4 py-3.5 flex flex-col justify-center gap-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-brand-blue" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              AI Win Probability
            </span>
          </div>
          <Badge variant="info" className="text-[10px]">
            Estimated
          </Badge>
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-[#94A3B8] mr-1.5">{report.teamA}</span>
            <span className="text-xl font-black text-pitch-400 tabular-nums">{teamAPct}%</span>
          </div>
          <div className="text-right">
            <span className="text-xl font-black text-brand-blue tabular-nums">{teamBPct}%</span>
            <span className="text-xs font-semibold text-[#94A3B8] ml-1.5">{report.teamB}</span>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-navy-900">
          <div
            className="h-full bg-gradient-to-r from-pitch-600 to-pitch-400 transition-all duration-500"
            style={{ width: `${teamAPct}%` }}
          />
          <div
            className="h-full bg-[#38BDF8] transition-all duration-500"
            style={{ width: `${teamBPct}%` }}
          />
        </div>

        <p className="text-[11px] text-[#94A3B8] leading-snug">{report.explanation}</p>
      </div>
    );
  }

  return (
    <Card className="border-white/[0.08] overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <CardTitle className="flex items-center gap-2 text-lg">
            <BrainCircuit className="h-5 w-5 text-brand-blue" aria-hidden="true" />
            AI Win Probability Engine
          </CardTitle>
          <Badge variant="info" className="gap-1">
            <Info className="h-3 w-3" aria-hidden="true" />
            Statistical Estimate · Not Guaranteed
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-pitch-500/25 bg-pitch-500/[0.06] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              {report.teamA}
            </p>
            <p className="mt-1 text-4xl font-black text-pitch-400 tabular-nums">
              {teamAPct}%
            </p>
          </div>
          <div className="rounded-2xl border border-brand-blue/25 bg-brand-blue/[0.06] p-4 text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              {report.teamB}
            </p>
            <p className="mt-1 text-4xl font-black text-brand-blue tabular-nums">
              {teamBPct}%
            </p>
          </div>
        </div>

        {/* Comparison Bar */}
        <div className="space-y-1.5">
          <div className="h-4 w-full rounded-full overflow-hidden flex bg-navy-900 border border-white/[0.06]">
            <div
              className="h-full bg-gradient-to-r from-pitch-600 to-pitch-400 transition-all duration-700"
              style={{ width: `${teamAPct}%` }}
            />
            <div
              className="h-full bg-[#38BDF8] transition-all duration-700"
              style={{ width: `${teamBPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-medium text-[#94A3B8]">
            <span>{report.situation}</span>
            <span className="tabular-nums shrink-0 ml-2">
              {report.remainingWickets} wkts · {report.remainingOvers} ov left
            </span>
          </div>
        </div>

        {/* Match Key Numbers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="rounded-xl bg-navy-900/90 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Score</p>
            <p className="text-lg font-extrabold text-white tabular-nums mt-0.5">
              {report.currentScore}/{report.wickets}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/90 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Run Rate</p>
            <p className="text-lg font-extrabold text-pitch-400 tabular-nums mt-0.5">
              {report.runRate.toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/90 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Req. RR</p>
            <p className="text-lg font-extrabold text-brand-blue tabular-nums mt-0.5">
              {report.requiredRunRate !== null ? report.requiredRunRate.toFixed(2) : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/90 border border-white/[0.06] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Overs Left</p>
            <p className="text-lg font-extrabold text-brand-purple tabular-nums mt-0.5">
              {report.remainingOvers}
            </p>
          </div>
        </div>

        {/* Probability Timeline Chart */}
        {history.length >= 2 && (
          <div className="rounded-2xl bg-navy-900/80 border border-white/[0.06] p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <TrendingUp className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                {report.teamA} Win Probability Timeline
              </span>
              <span className="text-[10px] text-[#94A3B8]">50% = Even contest</span>
            </div>
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
              <defs>
                <linearGradient id="wpAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {/* 50% line */}
              <line
                x1={padX}
                y1={toY(50)}
                x2={width - padX}
                y2={toY(50)}
                stroke="rgba(203,213,225,0.4)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <path d={areaTeamA} fill="url(#wpAreaGrad)" />
              <path d={pathTeamA} fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinejoin="round" />
              {history.map((p, i) => (
                <circle
                  key={p.seq}
                  cx={toX(i)}
                  cy={toY(p.teamAProbability)}
                  r={i === history.length - 1 ? 4.5 : 2.5}
                  fill={i === history.length - 1 ? '#4ADE80' : '#38BDF8'}
                >
                  <title>{`${p.label}: ${report.teamA} ${p.teamAProbability}% (${p.score}/${p.wickets})`}</title>
                </circle>
              ))}
            </svg>
            <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1 tabular-nums">
              <span>{history[0]?.label}</span>
              <span>{history[history.length - 1]?.label}</span>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-brand-blue/20 bg-brand-blue/[0.06] px-4 py-3 text-xs text-slate-200 leading-relaxed">
          <span className="font-bold text-brand-blue mr-1.5">Why it shifted:</span>
          {report.explanation}
        </div>
      </CardContent>
    </Card>
  );
}

