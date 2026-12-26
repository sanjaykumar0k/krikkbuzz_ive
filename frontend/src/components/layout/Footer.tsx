import { Link } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/[0.06] bg-navy-950/90">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <Logo size="sm" />
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
              Real-time ball-by-ball cricket match centre powered by WebSockets,
              PostgreSQL persistence, live predictions, and grounded AI insights.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-slate-300">
                Match Centre
              </p>
              <ul className="space-y-1.5 text-slate-400">
                <li>
                  <Link to="/live" className="hover:text-pitch-400 transition-colors">
                    Live Match
                  </Link>
                </li>
                <li>
                  <Link to="/predictions" className="hover:text-pitch-400 transition-colors">
                    Predictions
                  </Link>
                </li>
                <li>
                  <Link to="/leaderboard" className="hover:text-pitch-400 transition-colors">
                    Leaderboard
                  </Link>
                </li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-slate-300">
                Community
              </p>
              <ul className="space-y-1.5 text-slate-400">
                <li>
                  <Link to="/fan-zone" className="hover:text-pitch-400 transition-colors">
                    Fan Zone & AI
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-pitch-400 transition-colors">
                    Login
                  </Link>
                </li>
                <li>
                  <Link to="/signup" className="hover:text-pitch-400 transition-colors">
                    Create Account
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="md:text-right">
            <p className="text-xs font-semibold text-slate-300">
              Krikbuzz Live Platform
            </p>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Built with React, Vite, Express, Prisma, PostgreSQL & Socket.IO.
            </p>
          </div>
        </div>
        <div className="mt-8 border-t border-white/[0.06] pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>© {new Date().getFullYear()} Krikbuzz Live. All rights reserved.</span>
          <span>Every Ball. Every Moment. Live.</span>
        </div>
      </div>
    </footer>
  );
}

