import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { WifiOff } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Footer } from '@/components/layout/Footer';
import { AdminRoute, ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { PageGate } from '@/components/layout/PageGate';
import { WicketAlertWatcher } from '@/components/match/WicketAlertWatcher';
import { RadioPlayerBar } from '@/components/match/RadioPlayerBar';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { LiveMatchPage } from '@/pages/LiveMatchPage';
import { AIMatchIntelligencePage } from '@/pages/AIMatchIntelligencePage';
import { PredictionsPage } from '@/pages/PredictionsPage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { PlayerAnalyticsPage } from '@/pages/PlayerAnalyticsPage';
import { FanZonePage } from '@/pages/FanZonePage';
import { AskKrikbuzzPage } from '@/pages/AskKrikbuzzPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PublicProfilePage } from '@/pages/PublicProfilePage';
import { ForbiddenPage } from '@/pages/ForbiddenPage';
import { AdminDashboardPage } from '@/pages/AdminDashboardPage';

export default function App() {
  const isOnline = useOnlineStatus();

  return (
    <BrowserRouter>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-pitch-500 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-navy-950"
      >
        Skip to main content
      </a>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route
          path="*"
          element={
            <ProtectedRoute>
              <AppShell>
                {!isOnline && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-center gap-2 bg-amber-400/15 border-b border-amber-400/30 px-4 py-2 text-xs font-semibold text-amber-200"
                  >
                    <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    You are offline — showing the last cached scorecard snapshot.
                  </div>
                )}
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route
                    path="/live"
                    element={
                      <PageGate pageKey="live" label="Live Matches">
                        <LiveMatchPage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/matches/:id"
                    element={
                      <PageGate pageKey="live" label="Live Matches">
                        <LiveMatchPage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/intelligence"
                    element={
                      <PageGate pageKey="intelligence" label="AI Match Intelligence">
                        <AIMatchIntelligencePage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/predictions"
                    element={
                      <PageGate pageKey="predictions" label="Predictions Arena">
                        <PredictionsPage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/leaderboard"
                    element={
                      <PageGate pageKey="leaderboard" label="Leaderboard">
                        <LeaderboardPage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <PageGate pageKey="analytics" label="Player Analytics">
                        <PlayerAnalyticsPage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/fan-zone"
                    element={
                      <PageGate pageKey="fan-zone" label="Fan Zone">
                        <FanZonePage />
                      </PageGate>
                    }
                  />
                  <Route
                    path="/ask"
                    element={
                      <PageGate pageKey="ask" label="Ask Krikbuzz">
                        <AskKrikbuzzPage />
                      </PageGate>
                    }
                  />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/users/:id" element={<PublicProfilePage />} />
                  <Route path="/403" element={<ForbiddenPage />} />
                  <Route
                    path="/admin"
                    element={
                      <AdminRoute>
                        <AdminDashboardPage />
                      </AdminRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                <Footer />
                <WicketAlertWatcher matchId="demo" />
                <RadioPlayerBar matchId="demo" />
              </AppShell>
            </ProtectedRoute>
          }
        />
      </Routes>
      <Toaster
        position="top-right"
        richColors
        theme="dark"
        toastOptions={{
          style: {
            background: '#161D27',
            border: '1px solid #334155',
            color: '#FFFFFF',
          },
        }}
      />
    </BrowserRouter>
  );
}
