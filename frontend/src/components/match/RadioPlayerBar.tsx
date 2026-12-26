import { useCallback, useRef, useState } from 'react';
import { Radio, Volume2, VolumeX, X } from 'lucide-react';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useExperienceStore } from '@/store/experienceStore';
import type { BallBroadcastPayload } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Synthesize a short stadium cheer/roar burst using filtered noise (no audio asset needed). */
function playCrowdCheer(intensity: 'four' | 'six' | 'wicket'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const duration = intensity === 'six' ? 1.0 : intensity === 'wicket' ? 0.85 : 0.6;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = intensity === 'wicket' ? 950 : 1200;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(intensity === 'six' ? 0.12 : 0.08, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
  } catch {
    // Ignore autoplay restrictions.
  }
}

/**
 * Floating AM Radio Commentary mini-player.
 * Reads live incoming deliveries aloud via Web Speech API + plays optional crowd cheers.
 */
export function RadioPlayerBar({ matchId = 'demo' }: { matchId?: string }) {
  const {
    radioEnabled,
    crowdSoundEnabled,
    setRadioEnabled,
    setCrowdSoundEnabled,
  } = useExperienceStore();

  const [lastLine, setLastLine] = useState<string>('Tuning into live commentary…');
  const [lastOver, setLastOver] = useState<string>('');
  const lastSpokenSeqRef = useRef(0);

  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.04;
      utterance.pitch = 1;
      utterance.lang = 'en-IN';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors.
    }
  }, []);

  const handleBall = useCallback(
    (payload: BallBroadcastPayload) => {
      if (!radioEnabled) return;
      const ageMs = Date.now() - new Date(payload.createdAt).getTime();
      if (ageMs > 15000) return;
      if (payload.seq <= lastSpokenSeqRef.current) return;
      lastSpokenSeqRef.current = payload.seq;

      setLastOver(`${payload.over}.${payload.ball}`);
      setLastLine(payload.commentary);

      if (crowdSoundEnabled) {
        if (payload.isWicket) playCrowdCheer('wicket');
        else if (payload.runs === 6 && payload.extraType === 'NONE') playCrowdCheer('six');
        else if (payload.runs === 4 && payload.extraType === 'NONE') playCrowdCheer('four');
      }

      speak(`Over ${payload.over}.${payload.ball}. ${payload.commentary}`);
    },
    [radioEnabled, crowdSoundEnabled, speak]
  );

  useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: handleBall,
  });

  if (!radioEnabled) return null;

  return (
    <div
      role="region"
      aria-label="Live AM Radio commentary player"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl rounded-2xl border border-amber-400/40 bg-navy-950/95 px-4 py-3 shadow-2xl shadow-black/50 backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/35">
          <Radio className="h-5 w-5 animate-pulse" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
              Krikbuzz FM · Live Radio
            </span>
            {lastOver && (
              <span className="text-[10px] font-bold text-pitch-400 tabular-nums">
                Ov {lastOver}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-200 truncate mt-0.5">{lastLine}</p>
        </div>

        <button
          type="button"
          onClick={() => setCrowdSoundEnabled(!crowdSoundEnabled)}
          aria-label={crowdSoundEnabled ? 'Mute crowd ambience' : 'Enable crowd ambience'}
          aria-pressed={crowdSoundEnabled}
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors',
            crowdSoundEnabled
              ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
              : 'border-navy-700 bg-navy-900 text-slate-400 hover:text-white'
          )}
        >
          {crowdSoundEnabled ? (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
            }
            setRadioEnabled(false);
          }}
          aria-label="Close radio commentary player"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-400 hover:text-white hover:border-rose-500/40 transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

