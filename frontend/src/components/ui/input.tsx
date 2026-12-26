import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'w-full h-11 rounded-xl bg-[#0D1117] border border-[#475569] px-3.5 text-sm text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 transition-all disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

