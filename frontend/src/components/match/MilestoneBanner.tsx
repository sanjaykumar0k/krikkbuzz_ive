import { Award, Flame, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { Ball } from '@/lib/types';
import { cn } from '@/lib/utils';

interface DetectedMilestone {
  id: string;
  label: string;
  detail: string;
  tone: 'gold' | 'crimson' | 'emerald';
}

function detectMilestones(balls: Ball[], currentInnings: number): DetectedMilestone[] {
  const inningsBalls = balls.filter((b) => b.innings === currentInnings);
  if (inningsBalls.length === 0) return [];

  const found: DetectedMilestone[] = [];

  // 1. Hat-trick / Hat-trick threat detection on recent legal deliveries
  const recentLegal = inningsBalls.filter((b) => b.isLegal).slice(-3);
  if (recentLegal.length === 3 && recentLegal.every((b) => b.isWicket)) {
    found.push({
      id: `hattrick-${recentLegal[2].seq}`,
      label: 'HAT-TRICK!',
      detail: `Three wickets in three legal balls! Unbelievable spell by ${recentLegal[2].bowler}!`,
      tone: 'crimson',
    });
  } else if (recentLegal.length >= 2 && recentLegal.slice(-2).every((b) => b.isWicket)) {
    const last = recentLegal[recentLegal.length - 1];
    found.push({
      id: `ht-threat-${last.seq}`,
      label: 'HAT-TRICK BALL!',
      detail: `${last.bowler} is on a hat-trick after back-to-back wickets!`,
      tone: 'crimson',
    });
  }

  // 2. Batter 50 / 100 milestones
  const runsByBatter = new Map<string, number>();
  for (const b of inningsBalls) {
    if (b.extraType === 'NONE' || b.extraType === 'NO_BALL') {
      runsByBatter.set(b.batsman, (runsByBatter.get(b.batsman) ?? 0) + b.runs);
    }
  }
  for (const [name, runs] of runsByBatter.entries()) {
    if (runs >= 100) {
      found.push({
        id: `100-${currentInnings}-${name}`,
        label: `CENTURY! ${runs}*`,
        detail: `${name} brings up a magnificent hundred in innings ${currentInnings}!`,
        tone: 'gold',
      });
    } else if (runs >= 50) {
      found.push({
        id: `50-${currentInnings}-${name}`,
        label: `HALF-CENTURY! ${runs}`,
        detail: `${name} crosses fifty runs in innings ${currentInnings}!`,
        tone: 'gold',
      });
    }
  }

  // 3. Partnership 50+ / 100+
  let lastWicketIdx = -1;
  for (let i = inningsBalls.length - 1; i >= 0; i -= 1) {
    if (inningsBalls[i].isWicket) {
      lastWicketIdx = i;
      break;
    }
  }
  const pRuns = inningsBalls
    .slice(lastWicketIdx + 1)
    .reduce((sum, b) => sum + b.runs + b.extras, 0);
  if (pRuns >= 100) {
    found.push({
      id: `part-100-${currentInnings}-${lastWicketIdx}`,
      label: `100+ PARTNERSHIP`,
      detail: `Current stand has raced to ${pRuns} runs!`,
      tone: 'emerald',
    });
  } else if (pRuns >= 50) {
    found.push({
      id: `part-50-${currentInnings}-${lastWicketIdx}`,
      label: `50+ PARTNERSHIP`,
      detail: `Solid current stand of ${pRuns} runs powering the innings!`,
      tone: 'emerald',
    });
  }

  return found;
}

export function MilestoneBanner({
  balls,
  currentInnings,
}: {
  balls: Ball[];
  currentInnings: number;
}) {
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const milestones = detectMilestones(balls, currentInnings).filter(
    (m) => !dismissed[m.id]
  );

  if (milestones.length === 0) return null;

  const top = milestones[0];
  const Icon =
    top.tone === 'crimson' ? Flame : top.tone === 'gold' ? Award : Sparkles;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 animate-slide-in',
        top.tone === 'crimson'
          ? 'border-rose-500/45 bg-gradient-to-r from-rose-500/20 to-navy-900/90 text-rose-100'
          : top.tone === 'gold'
            ? 'border-amber-400/45 bg-gradient-to-r from-amber-400/20 to-navy-900/90 text-amber-100'
            : 'border-pitch-500/40 bg-gradient-to-r from-pitch-500/20 to-navy-900/90 text-pitch-100'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            top.tone === 'crimson'
              ? 'bg-rose-500/25 text-rose-300'
              : top.tone === 'gold'
                ? 'bg-amber-400/25 text-amber-300'
                : 'bg-pitch-500/25 text-pitch-400'
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="font-display text-sm font-extrabold tracking-wide">
            {top.label}
          </p>
          <p className="text-xs opacity-90 truncate">{top.detail}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setDismissed((d) => ({ ...d, [top.id]: true }))}
        aria-label="Dismiss milestone alert"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

