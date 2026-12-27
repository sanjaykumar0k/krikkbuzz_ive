import type {
  AdminStats,
  AuthResponse,
  Ball,
  ChatMessage,
  FanReactionEvent,
  FanZoneSummary,
  InningsSummaryData,
  LeaderboardEntry,
  Match,
  MatchPoll,
  MatchPredictionAnalyticsData,
  PlatformConfig,
  PlayerBattleData,
  PlayerMatchSummary,
  Prediction,
  PredictionBucket,
  PredictionInsights,
  ShotMapData,
  UpdateProfilePayload,
  User,
  UserGamification,
  UserPredictionStats,
  UserProfileResponse,
  WinProbabilityReport,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, string[]>;

  constructor(
    status: number,
    message: string,
    code?: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getStoredToken(): string | null {
  try {
    const raw = localStorage.getItem('krikbuzz-auth');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { token?: string | null } };
    return parsed?.state?.token ?? null;
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson
    ? ((await res.json().catch(() => ({}))) as Record<string, unknown>)
    : ({} as Record<string, unknown>);

  if (!isJson && !API_BASE && res.ok) {
    throw new ApiError(
      503,
      'Backend API is not connected. Set VITE_API_URL and VITE_WS_URL in Vercel Environment Variables and redeploy.',
      'BACKEND_NOT_CONFIGURED'
    );
  }

  if (!res.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : !isJson
          ? `Server returned non-JSON response (${res.status}). Check that VITE_API_URL points to your running backend.`
          : `Request failed with status ${res.status}`;
    throw new ApiError(
      res.status,
      message,
      typeof data.code === 'string' ? data.code : undefined,
      data.details as Record<string, string[]> | undefined
    );
  }

  return data as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  signup: (payload: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getProfile: (matchId = 'demo') =>
    request<UserProfileResponse>(`/api/auth/profile?matchId=${matchId}`),

  getMyAchievements: () =>
    request<UserGamification>('/api/auth/achievements'),

  updateProfile: (payload: UpdateProfilePayload) =>
    request<{ user: User }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getMatches: () => request<{ matches: Match[] }>('/api/matches'),

  createMatch: (payload: {
    teamA: string;
    teamB: string;
    name?: string;
    totalOvers?: number;
  }) =>
    request<{ match: Match }>('/api/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMatch: (id: string) => request<{ match: Match }>(`/api/matches/${id}`),

  getBalls: (id: string, since = 0) =>
    request<{ balls: Ball[] }>(`/api/matches/${id}/balls?since=${since}`),

  getSummaries: (id: string) =>
    request<{ summaries: InningsSummaryData[] }>(`/api/matches/${id}/summaries`),

  getPolls: (id: string) =>
    request<{ polls: MatchPoll[] }>(`/api/matches/${id}/polls`),

  votePoll: (id: string, pollId: string, optionId: string) =>
    request<{ polls: MatchPoll[] }>(`/api/matches/${id}/polls/vote`, {
      method: 'POST',
      body: JSON.stringify({ pollId, optionId }),
    }),

  getWinProbability: (id: string) =>
    request<WinProbabilityReport>(`/api/matches/${id}/win-probability`),

  getPredictionAnalytics: (id: string) =>
    request<MatchPredictionAnalyticsData>(`/api/matches/${id}/prediction-analytics`),

  getShotMap: (
    id: string,
    filters?: { innings?: number; batsman?: string; over?: number }
  ) => {
    const params = new URLSearchParams();
    if (filters?.innings !== undefined) params.set('innings', String(filters.innings));
    if (filters?.batsman) params.set('batsman', filters.batsman);
    if (filters?.over !== undefined) params.set('over', String(filters.over));
    const qs = params.toString();
    return request<ShotMapData>(`/api/matches/${id}/shot-map${qs ? `?${qs}` : ''}`);
  },

  getPlayers: (id: string) =>
    request<{ matchId: string; players: PlayerMatchSummary[] }>(`/api/matches/${id}/players`),

  getPlayerBattle: (id: string, playerA?: string, playerB?: string) => {
    const params = new URLSearchParams();
    if (playerA) params.set('playerA', playerA);
    if (playerB) params.set('playerB', playerB);
    const qs = params.toString();
    return request<PlayerBattleData>(`/api/matches/${id}/player-battle${qs ? `?${qs}` : ''}`);
  },

  getHighlights: (id: string) =>
    request<{
      matchId: string;
      latestOverRecap: {
        innings: number;
        over: number;
        runs: number;
        wickets: number;
        fours: number;
        sixes: number;
        headline: string;
      } | null;
      turningPoints: Array<{
        id: string;
        type: 'biggest_over' | 'wicket' | 'six' | 'over_recap' | 'milestone';
        badge: string;
        title: string;
        detail: string;
        innings: number;
        overLabel: string;
        seq: number;
      }>;
      stats: { totalFours: number; totalSixes: number; totalWickets: number; totalBalls: number };
    }>(`/api/matches/${id}/highlights`),

  getBowlingSpells: (id: string) =>
    request<{
      matchId: string;
      spells: Array<{
        bowler: string;
        overs: string;
        legalBalls: number;
        runsConceded: number;
        wickets: number;
        dots: number;
        foursConceded: number;
        sixesConceded: number;
        economy: number;
        overBreakdown: Array<{
          over: number;
          innings: number;
          runs: number;
          wickets: number;
          dots: number;
          legalBalls: number;
        }>;
      }>;
    }>(`/api/matches/${id}/bowling-spells`),

  getPredictions: (id: string) =>
    request<{
      predictions: Prediction[];
      totalPoints: number;
      stats?: UserPredictionStats;
    }>(`/api/matches/${id}/predictions`),

  getPredictionInsights: (id: string) =>
    request<PredictionInsights>(`/api/matches/${id}/predictions/insights`),

  submitPrediction: (
    id: string,
    payload: { innings: number; over: number; bucket: PredictionBucket }
  ) =>
    request<{ prediction: Prediction }>(`/api/matches/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLeaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${id}/leaderboard`
    ),

  getChatMessages: (id: string, limit = 50) =>
    request<{ messages: ChatMessage[] }>(
      `/api/matches/${id}/chat?limit=${limit}`
    ),

  getFanZone: (id: string) =>
    request<FanZoneSummary>(`/api/matches/${id}/fanzone`),

  sendReaction: (id: string, emoji: string, ballSeq?: number) =>
    request<FanReactionEvent>(`/api/matches/${id}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji, ballSeq }),
    }),

  postChatMessage: (id: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (id: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (
    id: string,
    action: 'start' | 'pause' | 'resume' | 'reset' | 'step'
  ) =>
    request<{
      action: string;
      status: string;
      matchId: string;
      message?: string;
      ball?: Ball;
    }>(`/api/matches/${id}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  getAdminStats: (matchId = 'demo') =>
    request<AdminStats>(`/api/admin/stats?matchId=${matchId}`),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ updated: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPublicProfile: (userId: string) =>
    request<{
      user: {
        id: string;
        name: string;
        role: 'FAN' | 'ADMIN';
        avatarUrl: string | null;
        location: string | null;
        favoriteTeam: string | null;
        bio: string | null;
        xpPoints: number;
        fanLevel: number;
        isSuspended: boolean;
        createdAt: string;
        stats: { totalPredictions: number; totalChatMessages: number };
        badges: Array<{ id: string; name: string; description: string; icon: string; xpReward: number; awardedAt: string }>;
      };
    }>(`/api/users/${userId}/public`),

  deleteMatch: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/matches/${id}`, { method: 'DELETE' }),

  // Admin RBAC Suite APIs
  adminGetUsers: () =>
    request<{
      users: Array<{
        id: string;
        name: string;
        email: string;
        role: 'FAN' | 'ADMIN';
        xpPoints: number;
        fanLevel: number;
        isSuspended: boolean;
        suspendedReason: string | null;
        createdAt: string;
        _count: { predictions: number; chatMessages: number; userAchievements: number };
      }>;
    }>('/api/admin/users'),

  adminChangeRole: (userId: string, role: 'FAN' | 'ADMIN') =>
    request<{ user: { id: string; role: 'FAN' | 'ADMIN' } }>(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  adminSetUserStatus: (userId: string, isSuspended: boolean, reason?: string) =>
    request<{ user: { id: string; isSuspended: boolean } }>(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isSuspended, reason }),
    }),

  adminAdjustXp: (userId: string, delta: number, reason: string) =>
    request<{ user: { id: string; xpPoints: number; fanLevel: number } }>(
      `/api/admin/users/${userId}/adjust-xp`,
      { method: 'POST', body: JSON.stringify({ delta, reason }) }
    ),

  adminGetPredictions: (matchId?: string) =>
    request<{
      predictions: Array<{
        id: string;
        matchId: string;
        innings: number;
        over: number;
        bucket: string;
        points: number | null;
        isCorrect: boolean | null;
        createdAt: string;
        user: { id: string; name: string; email: string; role: string };
        match: { id: string; name: string };
      }>;
    }>(`/api/admin/predictions${matchId ? `?matchId=${matchId}` : ''}`),

  adminAdjustPrediction: (
    predictionId: string,
    payload: { points: number; isCorrect: boolean; reason: string }
  ) =>
    request<{ prediction: { id: string; points: number } }>(
      `/api/admin/predictions/${predictionId}/adjust`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  adminGetChat: (matchId?: string) =>
    request<{
      messages: Array<{
        id: string;
        matchId: string;
        text: string;
        createdAt: string;
        user: { id: string; name: string; email: string; role: string };
        match: { id: string; name: string };
      }>;
    }>(`/api/admin/chat${matchId ? `?matchId=${matchId}` : ''}`),

  adminDeleteChat: (messageId: string, reason?: string) =>
    request<{ deleted: boolean; id: string }>(`/api/admin/chat/${messageId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  adminGetPolls: (matchId?: string) =>
    request<{
      polls: Array<{
        id: string;
        matchId: string;
        question: string;
        options: Array<{ id: string; label: string }>;
        status: string;
        createdAt: string;
        _count: { votes: number };
      }>;
    }>(`/api/admin/polls${matchId ? `?matchId=${matchId}` : ''}`),

  adminCreatePoll: (payload: { matchId: string; question: string; options: string[] }) =>
    request<{ poll: { id: string } }>('/api/admin/polls', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdatePoll: (pollId: string, payload: { question?: string; status?: 'OPEN' | 'CLOSED' }) =>
    request<{ poll: { id: string; status: string } }>(`/api/admin/polls/${pollId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminDeletePoll: (pollId: string) =>
    request<{ deleted: boolean; id: string }>(`/api/admin/polls/${pollId}`, { method: 'DELETE' }),

  adminGetAchievements: () =>
    request<{
      achievements: Array<{
        id: string;
        name: string;
        description: string;
        icon: string;
        requiredCondition: string;
        xpReward: number;
        _count: { userAchievements: number };
      }>;
    }>('/api/admin/achievements'),

  adminCreateAchievement: (payload: {
    name: string;
    description: string;
    icon: string;
    requiredCondition: string;
    xpReward: number;
  }) =>
    request<{ achievement: { id: string } }>('/api/admin/achievements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminDeleteAchievement: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/admin/achievements/${id}`, {
      method: 'DELETE',
    }),

  adminGetAuditLogs: (limit = 100) =>
    request<{
      logs: Array<{
        id: string;
        action: string;
        targetType: string;
        targetId: string;
        description: string;
        createdAt: string;
        admin: { id: string; name: string; email: string };
      }>;
    }>(`/api/admin/audit-logs?limit=${limit}`),

  adminGetSystemAnalytics: () =>
    request<{
      nodeVersion: string;
      uptimeSeconds: number;
      memoryMb: { rss: number; heapUsed: number; heapTotal: number };
      wsConnections: number;
      redisPubSubActive: boolean;
      aiService: { status: string; geminiConfigured: boolean; provider: string };
      simulator: { matchId: string; running: boolean; intervalMs: number; lastBallAt: string | null };
      counts: Record<string, number>;
    }>('/api/admin/system'),

  getPlatformConfig: () =>
    request<{ config: PlatformConfig }>('/api/platform/config'),

  adminUpdatePlatformConfig: (payload: Partial<Omit<PlatformConfig, 'updatedAt'>>) =>
    request<{ config: PlatformConfig }>('/api/admin/platform/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

