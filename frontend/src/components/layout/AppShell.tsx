import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Bot,
  BrainCircuit,
  Home,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/store/authStore';
import { useWicketNotifications } from '@/hooks/useWicketNotifications';
import { useExperienceStore } from '@/store/experienceStore';
import { unlockRadioAudio } from '@/components/match/RadioPlayerBar';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { usePlatformConfig } from '@/components/layout/PageGate';
import { cn } from '@/lib/utils';

interface NavEntry {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  adminOnly?: boolean;
  accent?: string;
  pageKey?: string;
}

const PRIMARY_NAV: NavEntry[] = [
  { to: '/', label: 'Home', shortLabel: 'Home', icon: Home, end: true },
  { to: '/live', label: 'Live Matches', shortLabel: 'Live', icon: Radio, pageKey: 'live' },
  { to: '/intelligence', label: 'AI Match Intelligence', shortLabel: 'AI Intel', icon: BrainCircuit, accent: 'text-brand-blue', pageKey: 'intelligence' },
  { to: '/predictions', label: 'Predictions Arena', shortLabel: 'Predict', icon: Target, pageKey: 'predictions' },
  { to: '/leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy, pageKey: 'leaderboard' },
  { to: '/analytics', label: 'Player Analytics', shortLabel: 'Players', icon: BarChart3, accent: 'text-brand-purple', pageKey: 'analytics' },
  { to: '/fan-zone', label: 'Fan Zone', shortLabel: 'Fan Zone', icon: MessageSquare, pageKey: 'fan-zone' },
  { to: '/ask', label: 'Ask Krikbuzz', shortLabel: 'Ask AI', icon: Bot, accent: 'text-pitch-400', pageKey: 'ask' },
  { to: '/profile', label: 'Profile', shortLabel: 'Profile', icon: UserIcon },
  { to: '/admin', label: 'Admin Dashboard', shortLabel: 'Admin', icon: ShieldCheck, adminOnly: true },
];

const MOBILE_BAR_PATHS = ['/', '/live', '/intelligence', '/predictions'];

function getPageTheme(pathname: string): string {
  if (pathname.startsWith('/live') || pathname.startsWith('/matches/')) return 'live';
  if (pathname.startsWith('/intelligence')) return 'intelligence';
  if (pathname.startsWith('/predictions')) return 'predictions';
  if (pathname.startsWith('/leaderboard')) return 'leaderboard';
  if (pathname.startsWith('/analytics')) return 'analytics';
  if (pathname.startsWith('/fan-zone')) return 'fanzone';
  if (pathname.startsWith('/ask')) return 'ask';
  if (pathname.startsWith('/profile')) return 'profile';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'home';
}

export function AppShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const wicketAlerts = useWicketNotifications();
  const { radioEnabled, setRadioEnabled } = useExperienceStore();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const pageTheme = getPageTheme(location.pathname);
  const { data: platformConfig } = usePlatformConfig();
  const disabledPages = platformConfig?.disabledPages ?? [];
  const isAdmin = user?.role === 'ADMIN';

  // Keep every user page synced in real time when an Admin changes settings, suspends a user, or edits matches.
  useMatchSocket({
    matchId: 'demo',
    initialSince: 0,
    onBall: () => undefined,
    onPlatformConfig: (config) => {
      queryClient.setQueryData(['platform-config'], config);
    },
    onMatchesUpdated: () => {
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
      void queryClient.invalidateQueries({ queryKey: ['matches-list'] });
    },
    onUserSuspended: ({ userId, reason }) => {
      if (user && user.id === userId) {
        logout();
        toast.error(reason || 'Your account has been suspended by an administrator.');
        navigate('/login', { replace: true });
      }
    },
  });

  const visibleNav = PRIMARY_NAV.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    if (!isAdmin && item.pageKey && disabledPages.includes(item.pageKey)) return false;
    return true;
  });
  const mobileBarItems = visibleNav.filter((item) => MOBILE_BAR_PATHS.includes(item.to));

  const handleLogout = () => {
    logout();
    setDrawerOpen(false);
    toast.success('Logged out successfully');
    navigate('/login', { replace: true });
  };

  return (
    <div
      data-page-theme={pageTheme}
      className="page-themed-shell min-h-screen flex text-[#F8FAFC] transition-colors duration-500"
    >
      {/* Desktop Sidebar Navigation */}
      <aside
        aria-label="Sidebar navigation"
        className="hidden lg:flex lg:w-64 xl:w-[272px] lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-40 border-r border-[#334155] bg-[#0D1117] shadow-2xl shadow-black/60"
      >
        <div className="flex h-16 items-center px-5 border-b border-white/[0.06]">
          <Logo size="md" />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#94A3B8]/70">
            Platform
          </p>
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500',
                  isActive
                    ? item.adminOnly
                      ? 'bg-rose-500/20 text-rose-100 border border-rose-400/70'
                      : 'bg-[#22C55E]/20 text-[#86EFAC] border border-[#4ADE80]/70'
                    : 'text-[#CBD5E1] hover:bg-[#1E2836] hover:text-white border border-transparent'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive
                        ? item.adminOnly
                          ? 'text-amber-300'
                          : 'text-pitch-400'
                        : item.accent ?? 'text-[#94A3B8] group-hover:text-white'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                  {isAdmin && item.pageKey && disabledPages.includes(item.pageKey) && (
                    <span className="ml-auto rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                      OFF
                    </span>
                  )}
                  {item.to === '/live' && !(isAdmin && item.pageKey && disabledPages.includes(item.pageKey)) && (
                    <span className="ml-auto flex h-2 w-2 rounded-full bg-rose-500 animate-pulse-live" aria-label="Live" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Sidebar Footer Controls */}
        <div className="p-3 border-t border-white/[0.06] space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !radioEnabled;
                setRadioEnabled(next);
                if (next) {
                  unlockRadioAudio('Krikbuzz FM live commentary on.');
                } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                toast.success(next ? 'Krikbuzz FM Live Radio ON' : 'Live Radio OFF');
              }}
              aria-pressed={radioEnabled}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors',
                radioEnabled
                  ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
                  : 'border-navy-700 bg-navy-900 text-[#94A3B8] hover:text-white'
              )}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              FM Radio
            </button>
            <button
              type="button"
              onClick={() => void wicketAlerts.toggle()}
              aria-pressed={wicketAlerts.enabled}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors',
                wicketAlerts.enabled
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-navy-700 bg-navy-900 text-[#94A3B8] hover:text-white'
              )}
            >
              {wicketAlerts.enabled ? (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Alerts
            </button>
          </div>

          {user && (
            <div className="rounded-xl border border-white/[0.07] bg-navy-850/90 p-2.5 space-y-2">
              <Link
                to="/profile"
                className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-navy-800/70 transition-colors"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-pitch-500/40 shrink-0"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pitch-500/20 text-xs font-bold text-pitch-400 shrink-0">
                    {user.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{user.name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Badge
                      variant={user.role === 'ADMIN' ? 'warning' : 'success'}
                      className="py-0 px-1.5 text-[9px]"
                    >
                      {user.role}
                    </Badge>
                  </div>
                </div>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout} className="w-full justify-center text-xs h-8">
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 xl:pl-[272px]">
        {/* Mobile/Tablet Top Bar */}
        <header className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between px-4 border-b border-white/[0.06] bg-navy-950/90 backdrop-blur-xl">
          <Logo size="sm" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void wicketAlerts.toggle()}
              aria-label={wicketAlerts.enabled ? 'Mute wicket notifications' : 'Enable wicket notifications'}
              aria-pressed={wicketAlerts.enabled}
              className={cn(
                'inline-flex h-9 w-9 items-center justify-center rounded-xl border',
                wicketAlerts.enabled
                  ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
                  : 'border-navy-700 bg-navy-900 text-[#94A3B8]'
              )}
            >
              {wicketAlerts.enabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen((p) => !p)}
              aria-label="Toggle full navigation menu"
              aria-expanded={drawerOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-200"
            >
              {drawerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Full Drawer */}
        {drawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <div className="relative z-10 w-72 max-w-[85vw] flex flex-col bg-[#0B111E] border-r border-white/[0.08] p-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-4 mb-3 border-b border-white/[0.06]">
                <Logo size="sm" />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-1 flex-1">
                {visibleNav.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                        isActive
                          ? 'bg-pitch-500/15 text-pitch-400 border border-pitch-500/30'
                          : 'text-[#94A3B8] hover:bg-navy-800 hover:text-white'
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
              <div className="pt-4 mt-4 border-t border-white/[0.06] space-y-2">
                {user && (
                  <Button variant="outline" onClick={handleLogout} className="w-full">
                    <LogOut className="h-4 w-4" />
                    Logout ({user.name.split(' ')[0]})
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        <main id="main-content" className="flex-1 pb-20 lg:pb-0">
          {platformConfig?.announcement && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                'flex items-center justify-center gap-2 border-b px-4 py-2 text-xs font-semibold',
                platformConfig.announcementLevel === 'danger'
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  : platformConfig.announcementLevel === 'warning'
                    ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
              )}
            >
              {platformConfig.announcementLevel === 'info' ? (
                <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{platformConfig.announcement}</span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid h-16 border-t border-[#334155] bg-[#0D1117] shadow-2xl shadow-black/70"
        style={{ gridTemplateColumns: `repeat(${mobileBarItems.length + 1}, minmax(0, 1fr))` }}
      >
        {mobileBarItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
                isActive ? 'text-pitch-400' : 'text-[#94A3B8]'
              )
            }
          >
            <item.icon className="h-4 w-4" />
            <span>{item.shortLabel}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[#94A3B8] hover:text-white"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

