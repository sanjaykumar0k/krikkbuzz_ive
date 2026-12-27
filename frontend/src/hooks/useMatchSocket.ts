import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  AchievementUnlockedEvent,
  BallBroadcastPayload,
  ChatMessage,
  CrowdConsensus,
  FanReactionEvent,
  InningsSummaryData,
  LeaderboardEntry,
  MatchPoll,
  MatchPredictionAnalyticsData,
  PlatformConfig,
  PredictionsScoredEvent,
  WinProbabilityReport,
} from '@/lib/types';

export type ConnectionState =
  | 'connecting'
  | 'syncing'
  | 'live'
  | 'reconnecting'
  | 'disconnected';

interface UseMatchSocketOptions {
  matchId: string;
  initialSince?: number;
  onBall: (payload: BallBroadcastPayload) => void;
  onCommentaryUpdate?: (data: {
    matchId: string;
    seq: number;
    commentary: string;
    source?: string;
  }) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onChatDeleted?: (data: { messageId: string; matchId: string }) => void;
  onFanReaction?: (reaction: FanReactionEvent) => void;
  onLeaderboardUpdate?: (leaderboard: LeaderboardEntry[]) => void;
  onInningsSummary?: (summary: InningsSummaryData) => void;
  onPollUpdate?: (polls: MatchPoll[]) => void;
  onPredictionConsensus?: (consensus: CrowdConsensus) => void;
  onPredictionsScored?: (event: PredictionsScoredEvent) => void;
  onMatchStatus?: (status: { status?: string; innings?: number }) => void;
  onMatchReset?: () => void;
  onWinProbability?: (report: WinProbabilityReport) => void;
  onMatchPrediction?: (analytics: MatchPredictionAnalyticsData) => void;
  onAchievementUnlocked?: (event: AchievementUnlockedEvent) => void;
  onPlatformConfig?: (config: PlatformConfig) => void;
  onUserSuspended?: (data: { userId: string; reason: string }) => void;
  onMatchesUpdated?: (data: { action: string; matchId: string }) => void;
}

const WS_BASE = (import.meta.env.VITE_WS_URL || window.location.origin).replace(
  /\/$/,
  ''
);

/**
 * Connects to Socket.IO namespace `/ws` with automatic `since` replay tracking.
 * On reconnect, always requests only deliveries strictly after `lastSeqRef.current`
 * so the client never misses or duplicates a ball.
 */
export function useMatchSocket({
  matchId,
  initialSince = 0,
  onBall,
  onCommentaryUpdate,
  onChatMessage,
  onChatDeleted,
  onFanReaction,
  onLeaderboardUpdate,
  onInningsSummary,
  onPollUpdate,
  onPredictionConsensus,
  onPredictionsScored,
  onMatchStatus,
  onMatchReset,
  onWinProbability,
  onMatchPrediction,
  onAchievementUnlocked,
  onPlatformConfig,
  onUserSuspended,
  onMatchesUpdated,
}: UseMatchSocketOptions) {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>('connecting');
  const [replayedCount, setReplayedCount] = useState(0);
  const [lastSeq, setLastSeq] = useState(initialSince);

  const lastSeqRef = useRef(initialSince);
  const socketRef = useRef<Socket | null>(null);

  const handlersRef = useRef({
    onBall,
    onCommentaryUpdate,
    onChatMessage,
    onChatDeleted,
    onFanReaction,
    onLeaderboardUpdate,
    onInningsSummary,
    onPollUpdate,
    onPredictionConsensus,
    onPredictionsScored,
    onMatchStatus,
    onMatchReset,
    onWinProbability,
    onMatchPrediction,
    onAchievementUnlocked,
    onPlatformConfig,
    onUserSuspended,
    onMatchesUpdated,
  });
  handlersRef.current = {
    onBall,
    onCommentaryUpdate,
    onChatMessage,
    onChatDeleted,
    onFanReaction,
    onLeaderboardUpdate,
    onInningsSummary,
    onPollUpdate,
    onPredictionConsensus,
    onPredictionsScored,
    onMatchStatus,
    onMatchReset,
    onWinProbability,
    onMatchPrediction,
    onAchievementUnlocked,
    onPlatformConfig,
    onUserSuspended,
    onMatchesUpdated,
  };

  useEffect(() => {
    lastSeqRef.current = initialSince;
    setLastSeq(initialSince);
    setConnectionState('connecting');

    const socket = io(`${WS_BASE}/ws`, {
      query: { matchId, since: String(lastSeqRef.current) },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    const hasConnectedOnce = { value: false };

    socket.on('connect', () => {
      setConnectionState('syncing');
      // On initial connect, server already starts replay from handshake query.since.
      // Only send explicit resync on subsequent reconnects to avoid duplicate handoffs.
      if (hasConnectedOnce.value) {
        socket.emit('resync', { since: lastSeqRef.current });
      }
      hasConnectedOnce.value = true;
    });

    socket.on('sync_complete', (data: { lastSeq: number; replayedCount: number }) => {
      if (data.lastSeq > lastSeqRef.current) {
        lastSeqRef.current = data.lastSeq;
        setLastSeq(data.lastSeq);
      }
      setReplayedCount(data.replayedCount ?? 0);
      setConnectionState('live');
    });

    socket.on('ball', (payload: BallBroadcastPayload) => {
      if (payload.seq <= lastSeqRef.current) {
        return;
      }
      lastSeqRef.current = payload.seq;
      setLastSeq(payload.seq);
      handlersRef.current.onBall(payload);
    });

    socket.on(
      'commentary_update',
      (data: {
        matchId: string;
        seq: number;
        commentary: string;
        source?: string;
      }) => {
        handlersRef.current.onCommentaryUpdate?.(data);
      }
    );

    socket.on(
      'commentary',
      (data: {
        matchId: string;
        seq: number;
        commentary: string;
        source?: string;
      }) => {
        handlersRef.current.onCommentaryUpdate?.(data);
      }
    );

    socket.on('win_probability', (report: WinProbabilityReport) => {
      handlersRef.current.onWinProbability?.(report);
    });

    socket.on('match_prediction', (analytics: MatchPredictionAnalyticsData) => {
      handlersRef.current.onMatchPrediction?.(analytics);
    });

    socket.on('achievement_unlocked', (event: AchievementUnlockedEvent) => {
      handlersRef.current.onAchievementUnlocked?.(event);
    });

    socket.on('chat_message', (message: ChatMessage) => {
      handlersRef.current.onChatMessage?.(message);
    });

    socket.on('chat_deleted', (data: { messageId: string; matchId: string }) => {
      handlersRef.current.onChatDeleted?.(data);
    });

    socket.on('platform_config', (data: { config: PlatformConfig }) => {
      if (data?.config) handlersRef.current.onPlatformConfig?.(data.config);
    });

    socket.on('user_suspended', (data: { userId: string; reason: string }) => {
      handlersRef.current.onUserSuspended?.(data);
    });

    socket.on('matches_updated', (data: { action: string; matchId: string }) => {
      handlersRef.current.onMatchesUpdated?.(data);
    });

    socket.on('fan_reaction', (reaction: FanReactionEvent) => {
      handlersRef.current.onFanReaction?.(reaction);
    });

    socket.on(
      'leaderboard_update',
      (data: { leaderboard: LeaderboardEntry[] }) => {
        handlersRef.current.onLeaderboardUpdate?.(data.leaderboard);
      }
    );

    socket.on('innings_summary', (summary: InningsSummaryData) => {
      handlersRef.current.onInningsSummary?.(summary);
    });

    socket.on('poll_update', (data: { polls: MatchPoll[] }) => {
      handlersRef.current.onPollUpdate?.(data.polls);
    });

    socket.on('prediction_consensus', (consensus: CrowdConsensus) => {
      handlersRef.current.onPredictionConsensus?.(consensus);
    });

    socket.on('predictions_scored', (event: PredictionsScoredEvent) => {
      handlersRef.current.onPredictionsScored?.(event);
    });

    socket.on('match_status', (data: { status?: string; innings?: number }) => {
      handlersRef.current.onMatchStatus?.(data);
    });

    socket.on('match_reset', () => {
      lastSeqRef.current = 0;
      setLastSeq(0);
      handlersRef.current.onMatchReset?.();
    });

    socket.on('disconnect', () => {
      setConnectionState('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId, initialSince]);

  return {
    connectionState,
    replayedCount,
    lastSeq,
  };
}

