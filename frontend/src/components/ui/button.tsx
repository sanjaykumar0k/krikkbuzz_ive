import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[#22C55E] text-[#031F0E] font-bold hover:bg-[#4ADE80] active:scale-[0.98] shadow-md shadow-emerald-500/20',
      secondary:
        'bg-[#1E2836] text-white hover:bg-[#2D3B4F] border border-[#475569] font-semibold',
      outline:
        'bg-transparent text-white border border-[#475569] hover:border-[#4ADE80] hover:text-[#4ADE80] hover:bg-[#161D27]',
      ghost: 'bg-transparent text-[#CBD5E1] hover:text-white hover:bg-[#1E2836]',
      danger:
        'bg-rose-500/20 text-rose-200 border border-rose-400/70 hover:bg-rose-500/30',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg',
      md: 'h-10 px-4 text-sm rounded-lg',
      lg: 'h-12 px-6 text-base rounded-xl',
      icon: 'h-9 w-9 rounded-lg p-0',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500/60 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

