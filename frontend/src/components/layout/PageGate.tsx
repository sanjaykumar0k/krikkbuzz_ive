import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ReactNode } from 'react';

export function usePlatformConfig() {
  return useQuery({
    queryKey: ['platform-config'],
    queryFn: async () => (await api.getPlatformConfig()).config,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function PageGate({
  pageKey,
  label,
  children,
}: {
  pageKey: string;
  label: string;
  children: ReactNode;
}) {
  const { user } = useAuthStore();
  const { data: config } = usePlatformConfig();

  const isAdmin = user?.role === 'ADMIN';
  const isMaintenance = Boolean(config?.maintenanceMode);
  const isDisabled = Boolean(config?.disabledPages?.includes(pageKey));

  if (!isAdmin && isMaintenance) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 border border-amber-400/35">
          <Wrench className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Under Maintenance
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          {config?.announcement ||
            'An administrator has temporarily enabled maintenance mode. Please check back shortly.'}
        </p>
      </div>
    );
  }

  if (!isAdmin && isDisabled) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300 border border-rose-500/35">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-white">
          {label} Unavailable
        </h1>
        <p className="text-sm text-slate-300">
          This page has been temporarily paused by an administrator.
        </p>
        <Link to="/">
          <Button variant="outline">Back to Home</Button>
        </Link>
      </div>
    );
  }

  return (
    <>
      {isAdmin && (isMaintenance || isDisabled) && (
        <div
          role="status"
          className="border-b border-amber-400/35 bg-amber-500/15 px-4 py-1.5 text-center text-xs font-semibold text-amber-200"
        >
          Admin Preview —{' '}
          {isMaintenance
            ? 'Maintenance Mode is ON (fans are blocked).'
            : `"${label}" is currently hidden/disabled for fans.`}
        </div>
      )}
      {children}
    </>
  );
}

