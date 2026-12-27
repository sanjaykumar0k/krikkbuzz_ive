import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Power, Radio, SlidersHorizontal, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import type { AnnouncementLevel, PlatformConfig } from '@/lib/types';
import { cn } from '@/lib/utils';

const USER_PAGES: Array<{ key: string; label: string; route: string; desc: string }> = [
  { key: 'live', label: 'Live Matches', route: '/live', desc: 'Scoreboard, ball-by-ball commentary, charts & highlights' },
  { key: 'intelligence', label: 'AI Match Intelligence', route: '/intelligence', desc: 'Win probability, predictor & interactive shot map' },
  { key: 'predictions', label: 'Predictions Arena', route: '/predictions', desc: 'Next-over predictions, crowd consensus & form stats' },
  { key: 'leaderboard', label: 'Leaderboard', route: '/leaderboard', desc: 'Live predictor standings & top 3 podium' },
  { key: 'analytics', label: 'Player Analytics', route: '/analytics', desc: 'Player battle comparisons & bowling economy grid' },
  { key: 'fan-zone', label: 'Fan Zone', route: '/fan-zone', desc: 'Live moderated chat, reactions & fan polls' },
  { key: 'ask', label: 'Ask Krikbuzz', route: '/ask', desc: 'Grounded AI assistant with voice input' },
];

export function AdminPagesControlTab({ onUpdated }: { onUpdated: () => void }) {
  const queryClient = useQueryClient();

  const configQuery = useQuery({
    queryKey: ['platform-config'],
    queryFn: async () => (await api.getPlatformConfig()).config,
  });

  const matchesQuery = useQuery({
    queryKey: ['matches-list'],
    queryFn: api.getMatches,
  });

  const [announcement, setAnnouncement] = useState('');
  const [level, setLevel] = useState<AnnouncementLevel>('info');
  const [featuredMatchId, setFeaturedMatchId] = useState('demo');

  const config = configQuery.data;

  useEffect(() => {
    if (config) {
      setAnnouncement(config.announcement ?? '');
      setLevel(config.announcementLevel);
      setFeaturedMatchId(config.featuredMatchId || 'demo');
    }
  }, [config]);

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<Omit<PlatformConfig, 'updatedAt'>>) =>
      api.adminUpdatePlatformConfig(payload),
    onSuccess: (res) => {
      queryClient.setQueryData(['platform-config'], res.config);
      toast.success('Live changes pushed to all user pages.');
      onUpdated();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update page controls.');
    },
  });

  const disabledPages = config?.disabledPages ?? [];
  const maintenanceMode = Boolean(config?.maintenanceMode);

  const togglePage = (key: string) => {
    const isCurrentlyDisabled = disabledPages.includes(key);
    const next = isCurrentlyDisabled
      ? disabledPages.filter((p) => p !== key)
      : [...disabledPages, key];
    updateMutation.mutate({ disabledPages: next });
  };

  const handleSaveBanner = (e: FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      announcement: announcement.trim() || null,
      announcementLevel: level,
      featuredMatchId,
    });
  };

  return (
    <div className="space-y-5">
      {/* Global Maintenance Mode */}
      <Card className={maintenanceMode ? 'border-amber-400/50 bg-amber-500/[0.06]' : ''}>
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/35">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-base font-bold text-white">
                  Global Maintenance Mode
                </h2>
                <Badge variant={maintenanceMode ? 'warning' : 'success'}>
                  {maintenanceMode ? 'ACTIVE' : 'OFF'}
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Blocks all fan user pages instantly with a maintenance screen while admins retain full access.
              </p>
            </div>
          </div>
          <Button
            variant={maintenanceMode ? 'primary' : 'outline'}
            size="sm"
            disabled={updateMutation.isPending}
            onClick={() => updateMutation.mutate({ maintenanceMode: !maintenanceMode })}
          >
            <Power className="h-4 w-4" aria-hidden="true" />
            {maintenanceMode ? 'Turn OFF' : 'Turn ON'}
          </Button>
        </CardContent>
      </Card>

      {/* Global Announcement Banner + Featured Match */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-sky-300" aria-hidden="true" />
            Live Announcement &amp; Featured Match
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveBanner} className="space-y-4">
            <div className="grid sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Site-Wide Announcement Banner (shown on every user page)
                </label>
                <Input
                  value={announcement}
                  onChange={(e) => setAnnouncement(e.target.value)}
                  placeholder="e.g., Rain delay update — play resumes at 8:15 PM IST"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Banner Style
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as AnnouncementLevel)}
                  className="w-full h-10 rounded-xl border border-slate-400/25 bg-[#0D1117] px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-pitch-500"
                >
                  <option value="info">Info (Blue)</option>
                  <option value="warning">Warning (Amber)</option>
                  <option value="danger">Alert (Red)</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-8">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Featured Match (shown first on Home page)
                </label>
                <select
                  value={featuredMatchId}
                  onChange={(e) => setFeaturedMatchId(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-400/25 bg-[#0D1117] px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-pitch-500"
                >
                  {(matchesQuery.data?.matches ?? [{ id: 'demo', name: 'Demo Match' }]).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4 flex gap-2">
                <Button type="submit" disabled={updateMutation.isPending} className="flex-1">
                  Apply Live
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={updateMutation.isPending || !announcement}
                  onClick={() => {
                    setAnnouncement('');
                    updateMutation.mutate({ announcement: null });
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Per-Page ON/OFF Toggles */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-base flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-pitch-400" aria-hidden="true" />
              User Page Visibility Controls
            </CardTitle>
            <Badge variant="info" className="text-[10px]">
              <Radio className="h-3 w-3 mr-1" aria-hidden="true" />
              Synced via WebSocket
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-3">
          {USER_PAGES.map((page) => {
            const isOff = disabledPages.includes(page.key);
            return (
              <div
                key={page.key}
                className={cn(
                  'rounded-2xl border p-4 flex items-center justify-between gap-3 transition-colors',
                  isOff
                    ? 'border-rose-500/35 bg-rose-500/[0.06]'
                    : 'border-white/[0.08] bg-[#0D1117]/75'
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-white truncate">{page.label}</p>
                    <Badge variant={isOff ? 'danger' : 'success'} className="py-0 px-1.5 text-[9px]">
                      {isOff ? 'DISABLED' : 'LIVE'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{page.desc}</p>
                </div>
                <Button
                  size="sm"
                  variant={isOff ? 'primary' : 'outline'}
                  disabled={updateMutation.isPending}
                  onClick={() => togglePage(page.key)}
                  className="shrink-0"
                >
                  {isOff ? 'Enable' : 'Disable'}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

