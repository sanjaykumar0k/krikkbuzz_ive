import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { BallBroadcastPayload } from '@/lib/types';
import { useNotificationStore } from '@/store/notificationStore';

/** Play a brief broadcast-style wicket alert tone using Web Audio API. */
function playWicketChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    // Crisp two-tone stadium alert chime
    playNote(660, 0, 0.16);
    playNote(440, 0.14, 0.24);
  } catch {
    // Browser autoplay policies may block sound before user interaction.
  }
}

// Track notified wicket keys across hooks/components so each wicket alerts only once.
const notifiedWickets = new Set<string>();

export function useWicketNotifications() {
  const supported =
    typeof window !== 'undefined' && 'Notification' in window;

  const { wicketAlertsEnabled, soundEnabled, setWicketAlertsEnabled } =
    useNotificationStore();

  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : 'denied'
  );
  const enabledRef = useRef(wicketAlertsEnabled);
  enabledRef.current = wicketAlertsEnabled;

  const toggle = useCallback(async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      toast.info('Wicket notifications muted.');
      return;
    }

    setWicketAlertsEnabled(true);

    if (!supported) {
      toast.success('In-app wicket notifications enabled!');
      return;
    }

    let nextPerm = Notification.permission;
    if (nextPerm === 'default') {
      nextPerm = await Notification.requestPermission();
      setPermission(nextPerm);
    }

    if (nextPerm === 'granted') {
      toast.success('Wicket notifications ON (in-app + browser push)!');
    } else {
      toast.success('In-app wicket notifications ON!');
    }
  }, [wicketAlertsEnabled, setWicketAlertsEnabled, supported]);

  const notifyWicket = useCallback(
    (payload: BallBroadcastPayload) => {
      if (!enabledRef.current || !payload.isWicket) return;

      const key = `${payload.matchId}-${payload.seq}`;
      if (notifiedWickets.has(key)) return;
      notifiedWickets.add(key);

      // Keep set bounded
      if (notifiedWickets.size > 200) {
        const first = notifiedWickets.values().next().value;
        if (first) notifiedWickets.delete(first);
      }

      const title = `WICKET! ${payload.battingTeam} ${payload.score}/${payload.wickets} (${payload.overs} ov)`;
      const body = `${payload.batsman} out (${payload.wicketType ?? 'out'}) b ${payload.bowler} — Over ${payload.over}.${payload.ball}`;

      if (soundEnabled) {
        playWicketChime();
      }

      toast.error(title, {
        description: body,
        duration: 6000,
      });

      if (supported && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            icon: '/icon.svg',
            tag: `wicket-${key}`,
          });
        } catch {
          // Ignore Notification errors in restricted environments.
        }
      }
    },
    [soundEnabled, supported]
  );

  return {
    supported,
    permission,
    enabled: wicketAlertsEnabled,
    toggle,
    notifyWicket,
  };
}
