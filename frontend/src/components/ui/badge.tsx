import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'live' | 'success' | 'warning' | 'danger' | 'info' | 'muted';
}

export function Badge({
  className,
  variant = 'default',
  ...props
}: BadgeProps) {
  const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-[#1E2836] text-white border-[#475569]',
    live: 'bg-rose-500/25 text-rose-100 border-rose-400/80',
    success: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/70',
    warning: 'bg-amber-400/20 text-amber-100 border-amber-300/70',
    danger: 'bg-rose-500/25 text-rose-100 border-rose-400/70',
    info: 'bg-sky-500/20 text-sky-100 border-sky-400/70',
    muted: 'bg-[#1E2836] text-[#E2E8F0] border-[#475569]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

