import { useCallback } from 'react';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useWicketNotifications } from '@/hooks/useWicketNotifications';
import type { BallBroadcastPayload } from '@/lib/types';

/**
 * Global background listener mounted in App so fans receive instant wicket
 * notifications (toast + sound + browser push) regardless of which page they view.
 * Skips historical replayed balls older than 15s on initial connection.
 */
export function WicketAlertWatcher({ matchId = 'demo' }: { matchId?: string }) {
  const { notifyWicket } = useWicketNotifications();

  const handleBall = useCallback(
    (payload: BallBroadcastPayload) => {
      if (!payload.isWicket) return;
      const ballAgeMs = Date.now() - new Date(payload.createdAt).getTime();
      if (ballAgeMs > 15000) return;
      notifyWicket(payload);
    },
    [notifyWicket]
  );

  useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: handleBall,
  });

  return null;
}
