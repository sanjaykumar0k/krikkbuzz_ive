import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/store/authStore';

export function ForbiddenPage() {
  const { user } = useAuthStore();

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-xl items-center px-4 py-12">
      <div className="glass-card w-full rounded-3xl border border-rose-400/40 p-8 text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300 border border-rose-400/40">
          <ShieldAlert className="h-8 w-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <Badge variant="danger">HTTP 403 · Access Denied</Badge>
          <h1 className="font-display text-3xl font-extrabold text-white">
            Admin Privileges Required
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            You do not have permission to view this restricted page or perform
            administrative actions. All protected API endpoints also enforce
            server-side RBAC.
          </p>
        </div>

        {user && (
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-400/25 bg-navy-900/90 px-4 py-1.5 text-xs text-slate-200">
            <ShieldCheck className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
            <span>Signed in as</span>
            <strong className="text-white">{user.name}</strong>
            <Badge variant={user.role === 'ADMIN' ? 'warning' : 'info'} className="py-0 px-1.5 text-[9px]">
              {user.role}
            </Badge>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to="/">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Button>
          </Link>
          <Link to="/live">
            <Button>Go to Live Match</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

