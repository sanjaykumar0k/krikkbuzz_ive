import { Link } from 'react-router-dom';
import { Logo } from '@/components/brand/Logo';

export function Footer() {
  return (
    <footer className="mt-10 border-t border-white/[0.06] bg-[#090C10]">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="text-xs text-slate-500">
            © {new Date().getFullYear()} Krikbuzz Live
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-400"
        >
          <Link to="/live" className="hover:text-pitch-400 transition-colors">
            Live Match
          </Link>
          <Link to="/intelligence" className="hover:text-pitch-400 transition-colors">
            AI Intel
          </Link>
          <Link to="/predictions" className="hover:text-pitch-400 transition-colors">
            Predictions
          </Link>
          <Link to="/leaderboard" className="hover:text-pitch-400 transition-colors">
            Leaderboard
          </Link>
          <Link to="/fan-zone" className="hover:text-pitch-400 transition-colors">
            Fan Zone
          </Link>
          <Link to="/ask" className="hover:text-pitch-400 transition-colors">
            Ask AI
          </Link>
        </nav>
      </div>
    </footer>
  );
}
