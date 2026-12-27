import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Mic, MicOff, Radio, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useExperienceStore } from '@/store/experienceStore';
import type { BallBroadcastPayload } from '@/lib/types';
import { cn } from '@/lib/utils';

let sharedAudioCtx: AudioContext | null = null;
let speakTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function pickBestVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    voices[0]
  );
}

/**
 * Speaks commentary reliably across Chromium/Safari/Firefox:
 * - Resumes paused synthesis queue
 * - Waits briefly after cancel() to avoid Chromium silently dropping the new utterance
 * - Falls back cleanly across English voices when en-IN isn't installed
 */
export function speakCommentary(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;

  try {
    const synth = window.speechSynthesis;
    if (speakTimer !== null) {
      window.clearTimeout(speakTimer);
      speakTimer = null;
    }
    if (synth.paused) synth.resume();
    synth.cancel();

    speakTimer = window.setTimeout(() => {
      speakTimer = null;
      try {
        const utterance = new SpeechSynthesisUtterance(cleaned);
        const voice = pickBestVoice();
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || 'en-US';
        utterance.rate = 1.02;
        utterance.pitch = 1;
        utterance.volume = 1;
        synth.speak(utterance);
      } catch {
        // Ignore synthesis runtime errors.
      }
    }, 60);
    return true;
  } catch {
    return false;
  }
}

/** Call directly inside a user click gesture so browsers allow live commentary audio. */
export function unlockRadioAudio(announce?: string): void {
  getAudioContext();
  if (announce) {
    speakCommentary(announce);
  }
}

/** Synthesize a short stadium cheer burst using filtered noise (no audio file needed). */
function playCrowdCheer(intensity: 'four' | 'six' | 'wicket'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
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
    gain.gain.linearRampToValueAtTime(intensity === 'six' ? 0.14 : 0.09, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
  } catch {
    // Ignore autoplay errors.
  }
}

function RadioPlayerSession({ matchId }: { matchId: string }) {
  const {
    crowdSoundEnabled,
    setRadioEnabled,
    setCrowdSoundEnabled,
  } = useExperienceStore();

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(speechSupported);
  const [matchLabel, setMatchLabel] = useState<string>('Krikbuzz FM');
  const [lastLine, setLastLine] = useState<string>('Tuning into live commentary…');
  const [lastOver, setLastOver] = useState<string>('');

  const lastSpokenSeqRef = useRef<number>(0);
  const readyForLiveRef = useRef<boolean>(false);
  const crowdEnabledRef = useRef(crowdSoundEnabled);
  const voiceEnabledRef = useRef(voiceEnabled);
  crowdEnabledRef.current = crowdSoundEnabled;
  voiceEnabledRef.current = voiceEnabled;

  // Warm up browser voices list (Chrome populates voices asynchronously).
  useEffect(() => {
    if (!speechSupported) return;
    window.speechSynthesis.getVoices();
    const handleVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoices);
    };
  }, [speechSupported]);

  // Seed immediately with the match's latest ball so the bar never hangs on "Tuning in…"
  useEffect(() => {
    let active = true;
    readyForLiveRef.current = false;
    lastSpokenSeqRef.current = 0;

    api
      .getMatch(matchId)
      .then(({ match }) => {
        if (!active) return;
        setMatchLabel(match.name);
        const latest = match.lastSixBalls?.[match.lastSixBalls.length - 1];
        if (latest) {
          setLastOver(`${latest.over}.${latest.ball}`);
          setLastLine(latest.commentary);
          lastSpokenSeqRef.current = Math.max(lastSpokenSeqRef.current, latest.seq);
        } else {
          lastSpokenSeqRef.current = Math.max(lastSpokenSeqRef.current, match.lastSeq);
          setLastLine('Waiting for the next live delivery…');
        }
        readyForLiveRef.current = true;
      })
      .catch(() => {
        if (!active) return;
        readyForLiveRef.current = true;
        setLastLine('Connected — waiting for the next live ball…');
      });

    return () => {
      active = false;
    };
  }, [matchId]);

  const handleBall = useCallback((payload: BallBroadcastPayload) => {
    setLastOver(`${payload.over}.${payload.ball}`);
    setLastLine(payload.commentary);

    // Wait until initial REST seed finishes so replay bursts don't spam speech.
    if (!readyForLiveRef.current) return;
    if (payload.seq <= lastSpokenSeqRef.current) return;
    lastSpokenSeqRef.current = payload.seq;

    if (crowdEnabledRef.current) {
      if (payload.isWicket) playCrowdCheer('wicket');
      else if (payload.runs === 6 && payload.extraType === 'NONE') playCrowdCheer('six');
      else if (payload.runs === 4 && payload.extraType === 'NONE') playCrowdCheer('four');
    }

    if (voiceEnabledRef.current) {
      const outcomePrefix = payload.isWicket
        ? 'Wicket! '
        : payload.runs === 6 && payload.extraType === 'NONE'
          ? 'Six! '
          : payload.runs === 4 && payload.extraType === 'NONE'
            ? 'Four! '
            : '';
      speakCommentary(
        `Over ${payload.over}.${payload.ball}. ${outcomePrefix}${payload.commentary}`
      );
    }
  }, []);

  const handleCommentaryUpdate = useCallback(
    (data: { seq: number; commentary: string }) => {
      if (data.seq >= lastSpokenSeqRef.current) {
        setLastLine(data.commentary);
      }
    },
    []
  );

  const { connectionState } = useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: handleBall,
    onCommentaryUpdate: handleCommentaryUpdate,
  });

  const handleReplay = () => {
    if (!lastLine || lastLine.startsWith('Tuning into') || lastLine.startsWith('Waiting for')) {
      unlockRadioAudio('Krikbuzz FM live commentary is active.');
      return;
    }
    const prefix = lastOver ? `Over ${lastOver}. ` : '';
    unlockRadioAudio(`${prefix}${lastLine}`);
  };

  const handleClose = () => {
    if (speakTimer !== null) {
      window.clearTimeout(speakTimer);
      speakTimer = null;
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setRadioEnabled(false);
  };

  return (
    <div
      role="region"
      aria-label="Live FM Radio commentary player"
      className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-amber-400/45 bg-[#0D1117]/95 px-4 py-3 shadow-2xl shadow-black/70 backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/35">
          <Radio
            className={cn('h-5 w-5', connectionState === 'live' && 'animate-pulse')}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-amber-300">
              Krikbuzz FM
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase',
                connectionState === 'live'
                  ? 'bg-pitch-500/15 text-pitch-400'
                  : 'bg-slate-500/15 text-slate-300'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  connectionState === 'live' ? 'bg-pitch-400 animate-pulse-live' : 'bg-slate-400'
                )}
              />
              {connectionState === 'live' ? 'LIVE' : connectionState}
            </span>
            {lastOver && (
              <span className="text-[10px] font-bold text-slate-300 tabular-nums">
                Ov {lastOver}
              </span>
            )}
            <span className="hidden sm:inline text-[10px] text-slate-500 truncate">
              {matchLabel}
            </span>
          </div>
          <p className="text-xs text-slate-100 truncate mt-0.5">
            {speechSupported
              ? lastLine
              : `${lastLine} (voice not supported in this browser)`}
          </p>
        </div>

        {/* Replay / Test Voice */}
        {speechSupported && (
          <button
            type="button"
            onClick={handleReplay}
            title="Play latest commentary aloud"
            aria-label="Play latest commentary aloud"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {/* Toggle Voice Commentary */}
        {speechSupported && (
          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (next) {
                unlockRadioAudio('Voice commentary on.');
              } else {
                window.speechSynthesis.cancel();
              }
            }}
            title={voiceEnabled ? 'Mute voice commentary' : 'Enable voice commentary'}
            aria-label={voiceEnabled ? 'Mute voice commentary' : 'Enable voice commentary'}
            aria-pressed={voiceEnabled}
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors',
              voiceEnabled
                ? 'border-pitch-500/45 bg-pitch-500/15 text-pitch-400'
                : 'border-navy-700 bg-navy-900 text-slate-400 hover:text-white'
            )}
          >
            {voiceEnabled ? (
              <Mic className="h-4 w-4" aria-hidden="true" />
            ) : (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Toggle Stadium Crowd Sound */}
        <button
          type="button"
          onClick={() => {
            getAudioContext();
            setCrowdSoundEnabled(!crowdSoundEnabled);
          }}
          title={crowdSoundEnabled ? 'Mute crowd sound' : 'Enable crowd sound'}
          aria-label={crowdSoundEnabled ? 'Mute crowd ambience' : 'Enable crowd ambience'}
          aria-pressed={crowdSoundEnabled}
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors',
            crowdSoundEnabled
              ? 'border-sky-400/45 bg-sky-500/15 text-sky-300'
              : 'border-navy-700 bg-navy-900 text-slate-400 hover:text-white'
          )}
        >
          {crowdSoundEnabled ? (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {/* Close */}
        <button
          type="button"
          onClick={handleClose}
          title="Close FM Radio"
          aria-label="Close radio commentary player"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-400 hover:text-white hover:border-rose-500/40 transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Floating FM Radio Commentary mini-player.
 * Only opens a WebSocket subscription when turned on, unlocks browser audio
 * on user interaction, and reads live incoming deliveries aloud via Web Speech API.
 */
export function RadioPlayerBar({ matchId = 'demo' }: { matchId?: string }) {
  const radioEnabled = useExperienceStore((s) => s.radioEnabled);
  const location = useLocation();

  if (!radioEnabled) return null;

  const routeMatch = location.pathname.match(/^\/matches\/([^/]+)/);
  const activeMatchId = routeMatch?.[1] || matchId;

  return <RadioPlayerSession matchId={activeMatchId} />;
}
