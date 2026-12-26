import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Ball } from './types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getTeamMeta(teamName: string): {
  short: string;
  flag: string;
  accent: string;
} {
  const key = teamName.toLowerCase();
  if (key.includes('india')) {
    return { short: 'IND', flag: 'IN', accent: 'from-blue-500 to-sky-400' };
  }
  if (key.includes('australia')) {
    return { short: 'AUS', flag: 'AU', accent: 'from-amber-400 to-yellow-500' };
  }
  if (key.includes('england')) {
    return { short: 'ENG', flag: 'GB', accent: 'from-rose-500 to-red-400' };
  }
  if (key.includes('pakistan')) {
    return { short: 'PAK', flag: 'PK', accent: 'from-emerald-500 to-green-400' };
  }
  return {
    short: teamName.slice(0, 3).toUpperCase(),
    flag: teamName.slice(0, 2).toUpperCase(),
    accent: 'from-pitch-500 to-emerald-400',
  };
}

export function getBallLabel(ball: Pick<Ball, 'runs' | 'extras' | 'extraType' | 'isWicket'>): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'WIDE') return ball.extras > 1 ? `WD+${ball.extras}` : 'WD';
  if (ball.extraType === 'NO_BALL') return ball.runs > 0 ? `NB+${ball.runs}` : 'NB';
  if (ball.extraType === 'BYE') return `B${ball.extras}`;
  if (ball.extraType === 'LEG_BYE') return `LB${ball.extras}`;
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

export function getBallBadgeClass(ball: Pick<Ball, 'runs' | 'extraType' | 'isWicket'>): string {
  if (ball.isWicket) {
    return 'bg-rose-500/20 text-rose-300 border-rose-500/50';
  }
  if (ball.runs === 6 && ball.extraType === 'NONE') {
    return 'bg-amber-400/20 text-amber-300 border-amber-400/50';
  }
  if (ball.runs === 4 && ball.extraType === 'NONE') {
    return 'bg-pitch-500/20 text-pitch-400 border-pitch-500/50';
  }
  if (ball.extraType === 'WIDE' || ball.extraType === 'NO_BALL') {
    return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  }
  if (ball.runs === 0 && ball.extraType === 'NONE') {
    return 'bg-navy-800 text-slate-400 border-navy-600';
  }
  return 'bg-navy-700/80 text-slate-100 border-navy-600';
}

export function getBallResultTitle(ball: Ball): string {
  if (ball.isWicket) return `WICKET${ball.wicketType ? ` (${ball.wicketType})` : ''}`;
  if (ball.extraType === 'WIDE') return `Wide (+${ball.extras})`;
  if (ball.extraType === 'NO_BALL') return `No Ball (+${ball.runs + ball.extras})`;
  if (ball.extraType === 'BYE') return `Bye (+${ball.extras})`;
  if (ball.extraType === 'LEG_BYE') return `Leg Bye (+${ball.extras})`;
  if (ball.runs === 6) return 'SIX!';
  if (ball.runs === 4) return 'FOUR!';
  if (ball.runs === 0) return 'Dot Ball';
  return `${ball.runs} Run${ball.runs === 1 ? '' : 's'}`;
}

export function formatTimeShort(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, legalBalls);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

