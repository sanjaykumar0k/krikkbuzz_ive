import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/brand/Logo';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { user, token, setAuth } = useAuthStore((s) => s);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const loginMutation = useMutation({
    mutationFn: () => api.login({ email: email.trim(), password }),
    onSuccess: (data) => {
      setAuth(data.token, data.user);
      toast.success(`Welcome back, ${data.user.name}!`);
      navigate(data.user.role === 'ADMIN' && from === '/admin' ? '/admin' : from, {
        replace: true,
      });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to sign in right now.';
      setError(msg);
      toast.error(msg);
    },
  });

  if (user && token) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }
    loginMutation.mutate();
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl items-center px-4 py-10">
      <div className="grid w-full overflow-hidden rounded-3xl border border-pitch-400/25 shadow-2xl shadow-black/60 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 flex-col justify-between p-8 page-hero-gold">
          <Logo size="md" />
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-pitch-300">
              Live Cricket Intelligence
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white leading-tight">
              Every ball, win swing, and prediction — in real time.
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sign in to compete in the Predictions Arena, unlock Fan XP badges, vote in live polls, and join moderated Fan Zone chat.
            </p>
          </div>
          <p className="text-[11px] text-slate-400">Krikbuzz Live 2.0 Broadcast Platform</p>
        </div>
        <Card className="w-full rounded-none border-0 md:col-span-7 flex items-center">
          <CardContent className="w-full p-7 sm:p-8 space-y-6">
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-3">
              <div className="md:hidden">
                <Logo size="md" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-white">
                  Welcome Back
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  Sign in to predict overs, join fan chat, and track your rank.
                </p>
              </div>
            </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="text-xs font-semibold text-slate-300"
              >
                Email Address
              </label>
              <Input
                id="login-email"
                type="email"
                placeholder="fan@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold text-slate-300"
              >
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={loginMutation.isPending}
            >
              <LogIn className="h-4 w-4" />
              {loginMutation.isPending ? 'Signing In…' : 'Sign In'}
            </Button>
          </form>

          {/* Admin Evaluation Note */}
          <p className="text-center text-[11px] text-slate-500">
            Admin evaluation credentials are shared privately in the submission notes.
          </p>

          <p className="text-center text-xs text-slate-400">
            New to Krikbuzz Live?{' '}
            <Link
              to="/signup"
              className="font-semibold text-pitch-400 hover:text-pitch-300"
            >
              Create a free account
            </Link>
          </p>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

