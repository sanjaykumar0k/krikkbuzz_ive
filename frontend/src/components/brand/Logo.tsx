import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function Logo({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <Link to="/" className={cn('inline-flex items-center gap-2.5 group', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center rounded-xl bg-gradient-to-br from-pitch-400 via-pitch-500 to-emerald-700 shadow-lg shadow-pitch-500/25 ring-1 ring-white/20',
          iconSize
        )}
      >
        <svg viewBox="0 0 36 36" className="h-[72%] w-[72%]" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="#0A1124" stroke="#34D399" strokeWidth="2.2" />
          <path
            d="M11 8.5C15.5 13 15.5 23 11 27.5"
            stroke="#34D399"
            strokeWidth="1.8"
            strokeDasharray="2.2 2"
            strokeLinecap="round"
          />
          <path
            d="M25 8.5C20.5 13 20.5 23 25 27.5"
            stroke="#F43F5E"
            strokeWidth="1.8"
            strokeDasharray="2.2 2"
            strokeLinecap="round"
          />
          <rect x="14.5" y="14.5" width="7" height="7" rx="1.5" fill="#10B981" />
        </svg>
        <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-navy-950 animate-pulse-live" />
      </div>
      <div className="flex flex-col leading-none">
        <span className={cn('font-display font-extrabold tracking-tight text-white', textSize)}>
          KRIK<span className="text-pitch-400">BUZZ</span>
        </span>
        <span className="text-[9px] font-bold uppercase tracking-[0.26em] text-slate-400 mt-0.5">
          LIVE
        </span>
      </div>
    </Link>
  );
}

