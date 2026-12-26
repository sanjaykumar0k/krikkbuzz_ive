import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/brand/Logo';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { user, token, setAuth } = useAuthStore((s) => s);
  const navigate = useNavigate();

  const signupMutation = useMutation({
    mutationFn: () =>
      api.signup({
        name: name.trim(),
        email: email.trim(),
        password,
      }),
    onSuccess: (data) => {
      setAuth(data.token, data.user);
      toast.success(`Account created! Welcome, ${data.user.name}.`);
      navigate('/', { replace: true });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to create account.';
      setError(msg);
      toast.error(msg);
    },
  });

  if (user && token) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    signupMutation.mutate();
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-4xl items-center px-4 py-10">
      <div className="grid w-full overflow-hidden rounded-3xl border border-brand-purple/30 shadow-2xl shadow-black/60 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 flex-col justify-between p-8 page-hero-violet">
          <Logo size="md" />
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#E2D6FF]">
              Join The Stadium
            </p>
            <h2 className="font-display text-2xl font-extrabold text-white leading-tight">
              Climb the leaderboard and unlock all 7 fan badges.
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every prediction, poll vote, reaction, and chat cheer earns Fan XP while your prediction points stay purely skill-based.
            </p>
          </div>
          <p className="text-[11px] text-slate-400">Free Fan account · Instant access</p>
        </div>
        <Card className="w-full rounded-none border-0 md:col-span-7">
          <CardContent className="p-7 sm:p-8 space-y-6">
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-3">
              <div className="md:hidden">
                <Logo size="md" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-white">
                  Create Your Fan Account
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  Join live predictions, fan chat, and compete on the leaderboard.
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
                htmlFor="signup-name"
                className="text-xs font-semibold text-slate-300"
              >
                Full Name
              </label>
              <Input
                id="signup-name"
                type="text"
                placeholder="Virat Fan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="signup-email"
                className="text-xs font-semibold text-slate-300"
              >
                Email Address
              </label>
              <Input
                id="signup-email"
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
                htmlFor="signup-password"
                className="text-xs font-semibold text-slate-300"
              >
                Password
              </label>
              <Input
                id="signup-password"
                type="password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="signup-confirm"
                className="text-xs font-semibold text-slate-300"
              >
                Confirm Password
              </label>
              <Input
                id="signup-confirm"
                type="password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={signupMutation.isPending}
            >
              <UserPlus className="h-4 w-4" />
              {signupMutation.isPending ? 'Creating Account…' : 'Sign Up'}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-400">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-pitch-400 hover:text-pitch-300"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

