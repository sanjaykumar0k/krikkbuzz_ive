export type Role = 'FAN' | 'ADMIN';

export type MatchStatus =
  | 'SCHEDULED'
  | 'LIVE'
  | 'INNINGS_BREAK'
  | 'PAUSED'
  | 'COMPLETED';

export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string | null;
  phone?: string | null;
  location?: string | null;
  favoriteTeam?: string | null;
  bio?: string | null;
  dateOfBirth?: string | null;
  createdAt?: string;
}

export interface UpdateProfilePayload {
  name?: string;
  avatarUrl?: string | null;
  phone?: string | null;
  location?: string | null;
  favoriteTeam?: string | null;
  bio?: string | null;
  dateOfBirth?: string | null;
}

export interface UserProfileResponse {
  user: User & { createdAt: string };
  stats: UserPredictionStats & { totalChatMessages: number };
  recentPredictions: Prediction[];
  recentMessages: Array<{
    id: string;
    matchId: string;
    text: string;
    createdAt: string;
  }>;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Ball {
  id?: string;
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  isLegal: boolean;
  commentary: string;
  createdAt: string;
}

export interface BallBroadcastPayload extends Ball {
  type: 'ball';
  wickets: number;
  score: number;
  overs: string;
  runRate: number;
  battingTeam: string;
  bowlingTeam: string;
  targetScore: number | null;
  status: MatchStatus;
  emittedAt?: number;
}

export interface Match {
  id: string;
  name: string;
  teamA: string;
  teamB: string;
  status: MatchStatus;
  totalOvers: number;
  currentInnings: number;
  currentScore: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  currentOver: number;
  runRate: number;
  requiredRunRate: number | null;
  targetScore: number | null;
  battingTeam: string;
  bowlingTeam: string;
  striker: string | null;
  nonStriker: string | null;
  currentBowler: string | null;
  firstInningsScore: number | null;
  firstInningsWickets: number | null;
  firstInningsBalls: number | null;
  lastSeq: number;
  lastSixBalls: Ball[];
  createdAt: string;
  updatedAt: string;
}

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number | null;
  isCorrect: boolean | null;
  actualRuns?: number | null;
  actualBucket?: PredictionBucket | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface BucketDistribution {
  bucket: PredictionBucket;
  count: number;
  percentage: number;
}

export interface CompletedOverSummary {
  innings: number;
  over: number;
  label: string;
  runs: number;
  wickets: number;
  boundaries: number;
  bucket: PredictionBucket;
}

export interface UserPredictionStats {
  totalPoints: number;
  totalPredictions: number;
  scoredCount: number;
  pendingCount: number;
  exactCount: number;
  adjacentCount: number;
  missedCount: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  tier: 'Rookie' | 'Analyst' | 'Tactician' | 'Oracle';
  rank: number | null;
  totalPlayers: number;
}

export interface CrowdConsensus {
  matchId: string;
  innings: number;
  over: number;
  totalVotes: number;
  distribution: BucketDistribution[];
}

export interface PredictionsScoredEvent {
  matchId: string;
  innings: number;
  over: number;
  actualRuns: number;
  actualBucket: PredictionBucket;
  results: Array<{ userId: string; points: number; isCorrect: boolean }>;
}

export interface PredictionInsights {
  matchId: string;
  innings: number;
  status: MatchStatus;
  phase: 'Powerplay' | 'Middle Overs' | 'Death Overs';
  ballsInCurrentOver: number;
  ballsUntilNextOver: number;
  nextOpenOver: number;
  upcomingOvers: number[];
  averageRunsPerOver: number;
  recentOvers: CompletedOverSummary[];
  historicalDistribution: BucketDistribution[];
  consensus: CrowdConsensus;
  userStats: UserPredictionStats | null;
  userPredictions: Prediction[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  text: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    role: Role;
    avatarUrl?: string | null;
    fanLevel?: number;
  };
}

export interface TrendingReaction {
  emoji: string;
  label: string;
  count: number;
}

export interface FanReactionEvent {
  id: string;
  matchId: string;
  emoji: string;
  label?: string;
  ballSeq?: number | null;
  userName: string;
  counts: Record<string, number>;
  trendingReactions?: TrendingReaction[];
  createdAt: string;
}

export interface FanZoneSummary {
  matchId: string;
  activeFans: number;
  activeParticipants?: number;
  totalMessages: number;
  topContributors: Array<{
    userId: string;
    name: string;
    role: Role;
    avatarUrl?: string | null;
    fanLevel?: number;
    messageCount: number;
  }>;
  reactions: Record<string, number>;
  trendingReactions?: TrendingReaction[];
  match: {
    id: string;
    name: string;
    status: MatchStatus;
    currentInnings: number;
    battingTeam: string;
    bowlingTeam: string;
    currentScore: number;
    wickets: number;
    overs: string;
    lastSixBalls: Ball[];
  };
}

export interface SimulatorState {
  matchId: string;
  running: boolean;
  intervalMs: number;
  lastBallAt: string | null;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  percentage: number;
}

export interface MatchPoll {
  id: string;
  question: string;
  status?: string;
  totalVotes: number;
  userVotedOption?: string | null;
  options: PollOption[];
}

export interface WinProbabilityPoint {
  seq: number;
  innings: number;
  label: string;
  score: number;
  wickets: number;
  teamAProbability: number;
  teamBProbability: number;
}

export interface WinProbabilityReport {
  matchId: string;
  teamA: string;
  teamB: string;
  battingTeam: string;
  currentInnings: number;
  currentScore: number;
  wickets: number;
  overs: string;
  runRate: number;
  targetScore: number | null;
  teamAProbability: number;
  teamBProbability: number;
  battingProbability: number;
  situation: string;
  explanation: string;
  requiredRunRate: number | null;
  remainingWickets: number;
  remainingOvers: string;
  history: WinProbabilityPoint[];
  isEstimated: true;
  disclaimer: string;
  updatedAt: string;
}

export interface MatchPredictionAnalyticsData {
  matchId: string;
  innings: number;
  over: number;
  expectedFinalScore: {
    predicted: number;
    low: number;
    high: number;
    currentScore: number;
    overs: string;
  };
  nextOverPrediction: {
    over: number;
    expectedRuns: number;
    low: number;
    high: number;
    confidence: number;
    bucket: PredictionBucket;
  };
  matchOutcome: {
    teamA: string;
    teamB: string;
    teamAProbability: number;
    teamBProbability: number;
    situation: string;
    factors: string[];
  };
  insights: {
    battingMomentum: 'High' | 'Balanced' | 'Low';
    bowlingPressure: 'High' | 'Moderate' | 'Low';
    scoringTrend: 'Accelerating' | 'Steady' | 'Slowing Down';
    last12Runs: number;
    last12Wickets: number;
    last12Boundaries: number;
    keySituations: string[];
  };
  isEstimated: true;
  disclaimer: string;
  updatedAt: string;
}

export interface ShotMarker {
  id: string;
  ballId: string;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  bowler: string;
  region: string;
  runs: number;
  isBoundary: boolean;
  isSix: boolean;
  x: number;
  y: number;
  commentary: string;
  isSimulated: boolean;
}

export interface ShotRegionStat {
  region: string;
  shots: number;
  runs: number;
  fours: number;
  sixes: number;
  singles: number;
}

export interface ShotMapData {
  matchId: string;
  isSimulated: true;
  disclaimer: string;
  totalShots: number;
  totalRuns: number;
  totalFours: number;
  totalSixes: number;
  availableBatters: string[];
  availableOvers: number[];
  regions: ShotRegionStat[];
  markers: ShotMarker[];
}

export interface PlayerMatchSummary {
  name: string;
  runs: number;
  ballsFaced: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  dotBallsFaced: number;
  dismissed: boolean;
  oversBowled: string;
  legalBallsBowled: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  dotBallsBowled: number;
  roleHint: 'Batter' | 'Bowler' | 'All-Rounder';
  perOverRuns: Array<{ over: number; label: string; runs: number; wickets: number }>;
}

export interface PlayerBattleData {
  matchId: string;
  availablePlayers: Array<{ name: string; roleHint: string; runs: number; wickets: number }>;
  playerA: PlayerMatchSummary | null;
  playerB: PlayerMatchSummary | null;
  headToHead: {
    available: boolean;
    note: string;
    matchups: Array<{
      batsman: string;
      bowler: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      wickets: number;
      dotBalls: number;
      strikeRate: number;
    }>;
  };
  comparisonChart: Array<{ metric: string; playerA: number; playerB: number }>;
}

export interface AchievementBadge {
  id: string;
  name: string;
  description: string;
  icon: string;
  requiredCondition: string;
  xpReward: number;
  unlocked: boolean;
  awardedAt: string | null;
}

export interface UserGamification {
  xpPoints: number;
  fanLevel: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  predictionSummary: {
    totalPredictions: number;
    correctPredictions: number;
    totalPredictionPoints: number;
    successRate: number;
  };
  participation: {
    chatMessages: number;
    reactions: number;
    pollVotes: number;
    recentPredictions: Array<{
      id: string;
      matchId: string;
      innings: number;
      over: number;
      bucket: string;
      points: number | null;
      isCorrect: boolean | null;
      createdAt: string;
    }>;
  };
  badges: AchievementBadge[];
}

export interface AchievementUnlockedEvent {
  userId: string;
  username: string;
  achievement: {
    id: string;
    name: string;
    icon: string;
    description: string;
    xpReward: number;
  };
  awardedAt: string;
}

export interface InningsSummaryData {
  matchId: string;
  innings: number;
  team: string;
  score: number;
  wickets: number;
  overs: string;
  runRate: number;
  summary: string;
  highlights: [string, string, string];
  source: 'gemini' | 'fallback';
  createdAt: string;
}

export interface AdminSystemEvent {
  id: string;
  type: 'ball' | 'wicket' | 'chat' | 'achievement' | string;
  title: string;
  detail: string;
  timestamp: string;
}

export interface AdminStats {
  totalUsers: number;
  activeFans?: number;
  activeConnections: number;
  matchConnections: number;
  totalDeliveries?: number;
  totalChatMessages?: number;
  totalReactions?: number;
  totalPolls?: number;
  redisPubSubActive?: boolean;
  aiHealth?: {
    status: 'online' | 'fallback';
    geminiConfigured: boolean;
    mode: string;
  };
  simulatorHealth?: {
    status: 'running' | 'paused';
    intervalMs: number;
    lastBallAt: string | null;
  };
  simulator: SimulatorState;
  match: Match | null;
  predictions: {
    total: number;
    scored: number;
    pending: number;
  };
  recentMessages: Array<
    ChatMessage & {
      user: {
        id: string;
        name: string;
        email: string;
        role: Role;
      };
    }
  >;
  recentEvents?: AdminSystemEvent[];
}

export type AnnouncementLevel = 'info' | 'warning' | 'danger';

export interface PlatformConfig {
  announcement: string | null;
  announcementLevel: AnnouncementLevel;
  maintenanceMode: boolean;
  disabledPages: string[];
  featuredMatchId: string;
  updatedAt: string;
}

