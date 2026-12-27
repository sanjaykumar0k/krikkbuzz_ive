import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart2,
  Bot,
  FileText,
  MessageSquare,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Target,
  Trash2,
  Users,
  Wifi,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { AdminPagesControlTab } from '@/components/admin/AdminPagesControlTab';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatOvers, formatTimeShort } from '@/lib/utils';

type AdminTab =
  | 'overview'
  | 'pages'
  | 'users'
  | 'matches'
  | 'chat'
  | 'predictions'
  | 'polls'
  | 'ai'
  | 'system'
  | 'audit';

const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'pages', label: 'Pages', icon: SlidersHorizontal },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'matches', label: 'Matches', icon: Play },
  { id: 'chat', label: 'Moderation', icon: MessageSquare },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'polls', label: 'Polls', icon: BarChart2 },
  { id: 'ai', label: 'AI Monitor', icon: Bot },
  { id: 'system', label: 'System', icon: Wifi },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
];

export function AdminDashboardPage() {
  const matchId = 'demo';
  const queryClient = useQueryClient();
  const { user: currentAdmin } = useAuthStore();
  const [tab, setTab] = useState<AdminTab>('overview');

  // Match creator form
  const [newTeamA, setNewTeamA] = useState('England');
  const [newTeamB, setNewTeamB] = useState('South Africa');
  const [newName, setNewName] = useState('');
  const [newOvers, setNewOvers] = useState('20');

  // Poll creator form
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Option A, Option B');

  const statsQuery = useQuery({
    queryKey: ['admin-stats', matchId],
    queryFn: () => api.getAdminStats(matchId),
    refetchInterval: 4000,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.adminGetUsers,
    enabled: tab === 'users' || tab === 'overview',
  });

  const matchesQuery = useQuery({
    queryKey: ['matches-list'],
    queryFn: api.getMatches,
    enabled: tab === 'matches',
  });

  const chatQuery = useQuery({
    queryKey: ['admin-chat'],
    queryFn: () => api.adminGetChat(),
    enabled: tab === 'chat',
  });

  const predictionsQuery = useQuery({
    queryKey: ['admin-predictions'],
    queryFn: () => api.adminGetPredictions(),
    enabled: tab === 'predictions',
  });

  const pollsQuery = useQuery({
    queryKey: ['admin-polls'],
    queryFn: () => api.adminGetPolls(),
    enabled: tab === 'polls',
  });

  const systemQuery = useQuery({
    queryKey: ['admin-system'],
    queryFn: api.adminGetSystemAnalytics,
    enabled: tab === 'system' || tab === 'ai',
    refetchInterval: 5000,
  });

  const auditQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => api.adminGetAuditLogs(100),
    enabled: tab === 'audit',
    refetchInterval: 6000,
  });

  const refreshAudit = () => void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });

  const simMutation = useMutation({
    mutationFn: (action: 'start' | 'pause' | 'resume' | 'reset' | 'step') =>
      api.simulate(matchId, action),
    onSuccess: (res, action) => {
      toast.success(res.message || `Simulation '${action}' completed.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-stats', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
      refreshAudit();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Simulation failed.'),
  });

  const createMatchMutation = useMutation({
    mutationFn: () =>
      api.createMatch({
        teamA: newTeamA.trim(),
        teamB: newTeamB.trim(),
        name: newName.trim() || undefined,
        totalOvers: Number(newOvers) || 20,
      }),
    onSuccess: (res) => {
      toast.success(`Created match: ${res.match.name}`);
      setNewName('');
      void queryClient.invalidateQueries({ queryKey: ['matches-list'] });
      refreshAudit();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed to create match.'),
  });

  const handleRoleToggle = async (userId: string, currentRole: 'FAN' | 'ADMIN') => {
    const nextRole = currentRole === 'ADMIN' ? 'FAN' : 'ADMIN';
    try {
      await api.adminChangeRole(userId, nextRole);
      toast.success(`Role changed to ${nextRole}`);
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Role update failed.');
    }
  };

  const handleSuspendToggle = async (userId: string, isSuspended: boolean) => {
    const reason = !isSuspended
      ? window.prompt('Reason for suspension:') || 'Policy violation'
      : undefined;
    if (!isSuspended && reason === null) return;
    try {
      await api.adminSetUserStatus(userId, !isSuspended, reason);
      toast.success(!isSuspended ? 'Account suspended' : 'Account reactivated');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Status update failed.');
    }
  };

  const handleAdjustXp = async (userId: string, name: string) => {
    const rawDelta = window.prompt(`XP delta for ${name} (e.g. 50 or -20):`);
    if (!rawDelta) return;
    const reason = window.prompt('Mandatory reason for audit log:');
    if (!reason || reason.trim().length < 3) {
      toast.error('An explicit reason is required for manual XP adjustments.');
      return;
    }
    try {
      await api.adminAdjustXp(userId, Number(rawDelta), reason);
      toast.success('XP adjusted & logged in Audit Log');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'XP adjustment failed.');
    }
  };

  const handleAdjustPrediction = async (predId: string, currentPts: number | null) => {
    const rawPts = window.prompt(`New points (current: ${currentPts ?? 'unscored'}):`, String(currentPts ?? 0));
    if (rawPts === null) return;
    const reason = window.prompt('Mandatory reason for audit log:');
    if (!reason || reason.trim().length < 3) {
      toast.error('An explicit reason is required for manual score adjustments.');
      return;
    }
    try {
      const pts = Number(rawPts);
      await api.adminAdjustPrediction(predId, { points: pts, isCorrect: pts >= 10, reason });
      toast.success('Prediction score adjusted & logged');
      void queryClient.invalidateQueries({ queryKey: ['admin-predictions'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Adjustment failed.');
    }
  };

  const handleDeleteChat = async (id: string) => {
    const reason = window.prompt('Moderation reason:', 'Inappropriate content') || 'Moderation policy';
    try {
      await api.adminDeleteChat(id, reason);
      toast.success('Message removed & logged');
      void queryClient.invalidateQueries({ queryKey: ['admin-chat'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Delete failed.');
    }
  };

  const handleCreatePoll = async (e: FormEvent) => {
    e.preventDefault();
    const options = pollOptions.split(',').map((s) => s.trim()).filter(Boolean);
    if (!pollQuestion.trim() || options.length < 2) {
      toast.error('Provide a question and at least 2 comma-separated options.');
      return;
    }
    try {
      await api.adminCreatePoll({ matchId: 'demo', question: pollQuestion, options });
      toast.success('Poll created & logged');
      setPollQuestion('');
      void queryClient.invalidateQueries({ queryKey: ['admin-polls'] });
      refreshAudit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create poll.');
    }
  };

  const stats = statsQuery.data;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
      {/* Admin Header */}
      <div className="page-hero-coral rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Badge variant="warning">
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Control Suite · RBAC Enforced
          </Badge>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Administration Console
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Every role change, suspension, moderation, adjustment, and simulator command is recorded in the Audit Log.
          </p>
        </div>
        {stats && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={stats.redisPubSubActive ? 'success' : 'muted'}>
              {stats.redisPubSubActive ? 'Redis Active' : 'Single-Instance WS'}
            </Badge>
            <Badge variant={stats.simulator.running ? 'live' : 'muted'}>
              {stats.simulator.running ? 'Simulator Running' : 'Simulator Paused'}
            </Badge>
          </div>
        )}
      </div>

      {/* 10-Tab Admin Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Admin sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${tab === t.id
                ? 'border-pitch-400 bg-gradient-to-r from-[#FFC947] to-[#FF7A3D] text-[#170E02]'
                : 'border-slate-400/25 bg-navy-900/90 text-slate-300 hover:text-white'
              }`}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Registered Users" value={stats?.totalUsers ?? 0} accent="text-pitch-400" />
            <KpiCard label="Active WebSockets" value={stats?.activeConnections ?? 0} accent="text-brand-blue" />
            <KpiCard label="Total Deliveries" value={stats?.totalDeliveries ?? 0} accent="text-white" />
            <KpiCard
              label="Demo Score"
              value={stats?.match ? `${stats.match.currentScore}/${stats.match.wickets}` : '--'}
              sub={stats?.match ? `${formatOvers(stats.match.legalBalls)} ov · Inn ${stats.match.currentInnings}` : ''}
              accent="text-pitch-300"
            />
          </div>
          {stats?.recentEvents && (
            <Card>
              <CardHeader><CardTitle>Recent System Activity</CardTitle></CardHeader>
              <CardContent className="divide-y divide-white/[0.06] p-0">
                {stats.recentEvents.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{ev.title}</p>
                      <p className="text-slate-400 truncate">{ev.detail}</p>
                    </div>
                    <span className="text-[10px] text-slate-400 tabular-nums">{formatTimeShort(ev.timestamp)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* USER MANAGEMENT */}
      {tab === 'users' && (
        <Card>
          <CardHeader>
            <CardTitle>User Management &amp; RBAC</CardTitle>
            <Badge variant="info">{usersQuery.data?.users.length ?? 0} users</Badge>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-navy-900/80 text-[10px] uppercase text-slate-400">
                  <th className="py-3 pl-5">User</th>
                  <th className="py-3 px-2">Role</th>
                  <th className="py-3 px-2">Status</th>
                  <th className="py-3 px-2 text-right">XP / Lv</th>
                  <th className="py-3 px-2 text-right">Activity</th>
                  <th className="py-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {(usersQuery.data?.users ?? []).map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  return (
                    <tr key={u.id}>
                      <td className="py-3 pl-5">
                        <p className="font-bold text-white">{u.name} {isSelf && <span className="text-pitch-300">(You)</span>}</p>
                        <p className="text-slate-400">{u.email}</p>
                      </td>
                      <td className="py-3 px-2">
                        <Badge variant={u.role === 'ADMIN' ? 'warning' : 'info'}>{u.role}</Badge>
                      </td>
                      <td className="py-3 px-2">
                        <Badge variant={u.isSuspended ? 'danger' : 'success'}>
                          {u.isSuspended ? 'Suspended' : 'Active'}
                        </Badge>
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums text-white font-semibold">
                        {u.xpPoints} XP (L{u.fanLevel})
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums text-slate-400">
                        {u._count.predictions}p · {u._count.chatMessages}c · {u._count.userAchievements}b
                      </td>
                      <td className="py-3 pr-5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <Button size="sm" variant="outline" disabled={isSelf && u.role === 'ADMIN'} onClick={() => void handleRoleToggle(u.id, u.role)}>
                            {u.role === 'ADMIN' ? 'Demote' : 'Make Admin'}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => void handleAdjustXp(u.id, u.name)}>
                            ±XP
                          </Button>
                          <Button size="sm" variant={u.isSuspended ? 'primary' : 'danger'} disabled={isSelf} onClick={() => void handleSuspendToggle(u.id, u.isSuspended)}>
                            {u.isSuspended ? 'Reactivate' : 'Suspend'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* MATCH CONTROL */}
      {tab === 'matches' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Simulator Controls (demo)</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Button onClick={() => simMutation.mutate('start')} disabled={simMutation.isPending}><Play className="h-4 w-4" />Start</Button>
              <Button variant="secondary" onClick={() => simMutation.mutate('pause')} disabled={simMutation.isPending}><Pause className="h-4 w-4" />Pause</Button>
              <Button variant="outline" onClick={() => simMutation.mutate('resume')} disabled={simMutation.isPending}><Play className="h-4 w-4" />Resume</Button>
              <Button variant="secondary" onClick={() => simMutation.mutate('step')} disabled={simMutation.isPending}><SkipForward className="h-4 w-4" />Manual Ball</Button>
              <Button variant="danger" onClick={() => { if (window.confirm('Reset demo match to 0/0?')) simMutation.mutate('reset'); }} disabled={simMutation.isPending}><RotateCcw className="h-4 w-4" />Reset Demo</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Create New Live Match</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={(e) => { e.preventDefault(); createMatchMutation.mutate(); }} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
                <Input placeholder="Team A" value={newTeamA} onChange={(e) => setNewTeamA(e.target.value)} required />
                <Input placeholder="Team B" value={newTeamB} onChange={(e) => setNewTeamB(e.target.value)} required />
                <Input placeholder="Title (optional)" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <Input type="number" min={2} max={50} value={newOvers} onChange={(e) => setNewOvers(e.target.value)} />
                <Button type="submit" disabled={createMatchMutation.isPending}><PlusCircle className="h-4 w-4" />Create Match</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>All Matches</CardTitle></CardHeader>
            <CardContent className="divide-y divide-white/[0.06] p-0">
              {(matchesQuery.data?.matches ?? []).map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div>
                    <p className="font-bold text-white">{m.name} <span className="text-slate-400">({m.id})</span></p>
                    <p className="text-slate-300 tabular-nums">{m.battingTeam} {m.currentScore}/{m.wickets} ({m.overs}/{m.totalOvers} ov)</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={m.status === 'LIVE' ? 'live' : 'muted'}>{m.status}</Badge>
                    {m.id !== 'demo' && (
                      <Button size="sm" variant="danger" onClick={async () => { await api.deleteMatch(m.id); toast.success('Match deleted'); void queryClient.invalidateQueries({ queryKey: ['matches-list'] }); refreshAudit(); }}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* CHAT MODERATION */}
      {tab === 'chat' && (
        <Card>
          <CardHeader><CardTitle>Chat Moderation</CardTitle><Badge variant="muted">{chatQuery.data?.messages.length ?? 0} messages</Badge></CardHeader>
          <CardContent className="divide-y divide-white/[0.05] p-0 max-h-[540px] overflow-y-auto">
            {(chatQuery.data?.messages ?? []).map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-3 px-5 py-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-white">{m.user.name} <span className="text-slate-400 font-normal">({m.user.email} · {m.matchId})</span></p>
                  <p className="text-slate-200 mt-0.5 break-words">{m.text}</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => void handleDeleteChat(m.id)}><Trash2 className="h-3.5 w-3.5" />Remove</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* PREDICTION MONITORING */}
      {tab === 'predictions' && (
        <Card>
          <CardHeader><CardTitle>Prediction Monitoring &amp; Audited Adjustments</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-navy-900/80 text-[10px] uppercase text-slate-400">
                  <th className="py-3 pl-5">Fan</th>
                  <th className="py-3 px-2">Match / Over</th>
                  <th className="py-3 px-2">Bucket</th>
                  <th className="py-3 px-2 text-right">Points</th>
                  <th className="py-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {(predictionsQuery.data?.predictions ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pl-5 font-semibold text-white">{p.user.name}</td>
                    <td className="py-2.5 px-2 text-slate-300">{p.matchId} · I{p.innings} Ov {p.over + 1}</td>
                    <td className="py-2.5 px-2"><Badge variant="muted">{p.bucket}</Badge></td>
                    <td className="py-2.5 px-2 text-right font-bold tabular-nums text-pitch-300">{p.points ?? 'Pending'}</td>
                    <td className="py-2.5 pr-5 text-right">
                      <Button size="sm" variant="outline" onClick={() => void handleAdjustPrediction(p.id, p.points)}>Adjust (Audit)</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* POLL MANAGEMENT */}
      {tab === 'polls' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create Fan Poll</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePoll} className="grid gap-3 md:grid-cols-3 items-end">
                <Input placeholder="Poll question…" value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} required />
                <Input placeholder="Options (comma-separated)" value={pollOptions} onChange={(e) => setPollOptions(e.target.value)} required />
                <Button type="submit"><PlusCircle className="h-4 w-4" />Create Poll</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Manage Polls</CardTitle></CardHeader>
            <CardContent className="divide-y divide-white/[0.05] p-0">
              {(pollsQuery.data?.polls ?? []).map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div>
                    <p className="font-bold text-white">{p.question}</p>
                    <p className="text-slate-400">{p._count.votes} votes · {p.matchId}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={p.status === 'OPEN' ? 'success' : 'muted'}>{p.status}</Badge>
                    <Button size="sm" variant="outline" onClick={async () => { await api.adminUpdatePoll(p.id, { status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN' }); void queryClient.invalidateQueries({ queryKey: ['admin-polls'] }); refreshAudit(); }}>
                      {p.status === 'OPEN' ? 'Close' : 'Reopen'}
                    </Button>
                    <Button size="sm" variant="danger" onClick={async () => { await api.adminDeletePoll(p.id); void queryClient.invalidateQueries({ queryKey: ['admin-polls'] }); refreshAudit(); }}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* AI MONITORING */}
      {tab === 'ai' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <KpiCard label="AI Provider" value={systemQuery.data?.aiService.provider ?? 'Loading…'} accent="text-brand-purple" />
          <KpiCard label="AI Status" value={systemQuery.data?.aiService.status?.toUpperCase() ?? '—'} accent="text-pitch-400" />
          <KpiCard label="Gemini Key Configured" value={systemQuery.data?.aiService.geminiConfigured ? 'YES' : 'FALLBACK'} accent="text-brand-blue" />
        </div>
      )}

      {/* SYSTEM ANALYTICS */}
      {tab === 'system' && systemQuery.data && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Node Runtime" value={systemQuery.data.nodeVersion} accent="text-white" />
            <KpiCard label="Uptime" value={`${systemQuery.data.uptimeSeconds}s`} accent="text-pitch-400" />
            <KpiCard label="Memory RSS" value={`${systemQuery.data.memoryMb.rss} MB`} sub={`Heap: ${systemQuery.data.memoryMb.heapUsed} MB`} accent="text-brand-blue" />
            <KpiCard label="Audit Log Rows" value={systemQuery.data.counts.totalAuditLogs} sub={`${systemQuery.data.counts.suspendedUsers} suspended`} accent="text-brand-purple" />
          </div>
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Interactive OpenAPI 3.0 Documentation</p>
                <p className="text-xs text-slate-400">Browse all REST endpoints, WebSocket hub details, and RBAC auth requirements.</p>
              </div>
              <a href="/api/docs" target="_blank" rel="noreferrer">
                <Button variant="secondary" size="sm">Open /api/docs</Button>
              </a>
            </CardContent>
          </Card>
        </div>
      )}

      {/* AUDIT LOGS */}
      {tab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle>Administrative Audit Log</CardTitle>
            <Badge variant="warning">{auditQuery.data?.logs.length ?? 0} entries</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-white/[0.05] p-0 max-h-[560px] overflow-y-auto">
            {(auditQuery.data?.logs ?? []).length === 0 ? (
              <p className="p-6 text-xs text-slate-400 text-center">No audit entries recorded yet.</p>
            ) : (
              (auditQuery.data?.logs ?? []).map((log) => (
                <div key={log.id} className="px-5 py-3 text-xs flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="info" className="text-[9px] py-0 px-1.5">{log.action}</Badge>
                      <span className="font-bold text-white">{log.admin.name}</span>
                      <span className="text-slate-400">{log.targetType}: {log.targetId}</span>
                    </div>
                    <p className="text-slate-200">{log.description}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{formatTimeShort(log.createdAt)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'pages' && <AdminPagesControlTab onUpdated={refreshAudit} />}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent = 'text-white',
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs font-medium text-slate-400">{label}</p>
        <p className={`mt-1 font-display text-2xl font-extrabold tabular-nums ${accent}`}>{value}</p>
        {sub && <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{sub}</p>}
      </CardContent>
    </Card>
  );
}
