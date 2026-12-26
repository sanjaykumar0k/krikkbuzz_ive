import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/store/authStore';
import { useWicketNotifications } from '@/hooks/useWicketNotifications';
import { useExperienceStore } from '@/store/experienceStore';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/live', label: 'Live Matches', icon: Radio },
  { to: '/predictions', label: 'Predictions', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/fan-zone', label: 'Fan Zone', icon: MessageSquare },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const wicketAlerts = useWicketNotifications();
  const { radioEnabled, setRadioEnabled } = useExperienceStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    toast.success('Logged out successfully');
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-navy-950/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo size="md" />

        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-pitch-500/15 text-pitch-400'
                    : 'text-slate-300 hover:bg-navy-800/70 hover:text-white'
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-amber-400/15 text-amber-300'
                    : 'text-amber-300/80 hover:bg-amber-400/10 hover:text-amber-200'
                )
              }
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </NavLink>
          )}
        </nav>

        <div className="hidden lg:flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !radioEnabled;
              setRadioEnabled(next);
              toast.success(next ? 'Krikbuzz FM Live Radio ON' : 'Live Radio OFF');
            }}
            aria-label={radioEnabled ? 'Turn off radio commentary' : 'Turn on radio commentary'}
            aria-pressed={radioEnabled}
            title="Toggle AM Radio Live Commentary"
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors',
              radioEnabled
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-navy-700 bg-navy-900 text-slate-400 hover:text-white'
            )}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            FM
          </button>

          <button
            type="button"
            onClick={() => void wicketAlerts.toggle()}
            aria-label={
              wicketAlerts.enabled
                ? 'Mute wicket notifications'
                : 'Enable wicket notifications'
            }
            aria-pressed={wicketAlerts.enabled}
            title={
              wicketAlerts.enabled
                ? 'Wicket notifications ON (click to mute)'
                : 'Wicket notifications OFF (click to enable)'
            }
            className={cn(
              'relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500',
              wicketAlerts.enabled
                ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400 hover:bg-pitch-500/25'
                : 'border-navy-700 bg-navy-900 text-slate-400 hover:text-white'
            )}
          >
            {wicketAlerts.enabled ? (
              <>
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse-live" />
              </>
            ) : (
              <BellOff className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <>
              <NavLink
                to="/profile"
                aria-label="Open profile page"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 transition-all',
                    isActive
                      ? 'border-pitch-500/60 bg-pitch-500/15 ring-1 ring-pitch-500/30'
                      : 'border-navy-700 bg-navy-900/80 hover:border-pitch-500/40 hover:bg-navy-800/80'
                  )
                }
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="h-6 w-6 rounded-full object-cover ring-1 ring-pitch-500/40"
                  />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold text-white max-w-[140px] truncate">
                  {user.name}
                </span>
                <Badge variant={user.role === 'ADMIN' ? 'warning' : 'success'}>
                  {user.role}
                </Badge>
              </NavLink>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Sign Up</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="lg:hidden border-t border-white/[0.06] bg-navy-950/95 px-4 pb-5 pt-3 space-y-1.5"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-pitch-500/15 text-pitch-400'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-amber-400/15 text-amber-300'
                    : 'text-amber-300/80 hover:bg-amber-400/10'
                )
              }
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Dashboard
            </NavLink>
          )}

          <div className="pt-3 mt-2 border-t border-white/[0.06] flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Open profile page"
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-navy-900 border border-navy-800 hover:border-pitch-500/40 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="h-7 w-7 rounded-full object-cover shrink-0 ring-1 ring-pitch-500/40"
                      />
                    ) : (
                      <UserIcon className="h-4 w-4 text-pitch-400 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-sm font-semibold text-white truncate">
                      {user.name}
                    </span>
                  </div>
                  <Badge variant={user.role === 'ADMIN' ? 'warning' : 'success'}>
                    {user.role}
                  </Badge>
                </Link>
                <Button variant="outline" onClick={handleLogout} className="w-full">
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Sign Up</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

