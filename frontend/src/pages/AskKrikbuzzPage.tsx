import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Bot, Info, Loader2, Mic, MicOff, Send, Sparkles, User, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isEstimate?: boolean;
  timestamp: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Who is the most economical bowler?',
  "What is India's winning probability?",
  'How many runs are required?',
  'Which batsman is performing better?',
  'What happened in the last over?',
];

export function AskKrikbuzzPage() {
  const matchId = 'demo';
  const [question, setQuestion] = useState('');
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Ask Krikbuzz! Ask me anything about the live match — I answer strictly from verified PostgreSQL statistics and clearly mark any probability estimates.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (q: string) => api.askMatch(matchId, q),
    onSuccess: (data) => {
      const lower = data.answer.toLowerCase();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          isEstimate: lower.includes('estimated') || lower.includes('probability'),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Could not fetch answer.');
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Sorry, I could not reach the match stats service right now. Please try again.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    },
  });

  const submitQuestion = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || askMutation.isPending) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setQuestion('');
    askMutation.mutate(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitQuestion(question);
  };

  const handleVoice = () => {
    const SpeechRec =
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }>).webkitSpeechRecognition;

    if (!SpeechRec) {
      toast.info('Voice input is not supported in this browser.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        submitQuestion(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 space-y-5">
      {/* Conversational AI Studio Banner */}
      <div className="page-hero-violet rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-pitch-400/50 bg-pitch-500/18 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-pitch-300">
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            Grounded AI Terminal
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Ask Krikbuzz
          </h1>
          <p className="text-sm text-slate-300">
            Verified answers sourced directly from live PostgreSQL match statistics — zero hallucinated stats.
          </p>
        </div>
        <Badge variant="info" className="self-start sm:self-auto gap-1">
          <Info className="h-3 w-3" />
          Facts vs Estimates Separated
        </Badge>
      </div>

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={askMutation.isPending}
            onClick={() => submitQuestion(q)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-navy-850 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:border-pitch-500/40 hover:text-pitch-400 transition-colors disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3 text-pitch-400" aria-hidden="true" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <Card className="flex flex-col h-[560px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  msg.role === 'user'
                    ? 'border-brand-blue/30 bg-brand-blue/15 text-brand-blue'
                    : 'border-pitch-500/30 bg-pitch-500/15 text-pitch-400'
                }`}
              >
                {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed border ${
                  msg.role === 'user'
                    ? 'bg-brand-blue/15 border-brand-blue/30 text-white'
                    : 'bg-navy-900/90 border-white/[0.08] text-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11px] font-bold text-[#94A3B8]">
                    {msg.role === 'user' ? 'You' : 'Ask Krikbuzz'}
                  </span>
                  {msg.role === 'assistant' && msg.id !== 'welcome' && (
                    <Badge
                      variant={msg.isEstimate ? 'warning' : 'success'}
                      className="py-0 px-1.5 text-[9px]"
                    >
                      {msg.isEstimate ? 'Statistical Estimate' : 'Verified DB Fact'}
                    </Badge>
                  )}
                  <span className="text-[10px] text-[#94A3B8]/70 ml-auto tabular-nums">
                    {msg.timestamp}
                  </span>
                </div>
                <p>{msg.text}</p>
                {msg.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => speakText(msg.text)}
                    className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-[#94A3B8] hover:text-pitch-400"
                  >
                    <Volume2 className="h-3 w-3" />
                    Listen
                  </button>
                )}
              </div>
            </div>
          ))}

          {askMutation.isPending && (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-pitch-500/30 bg-pitch-500/15 text-pitch-400">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-navy-900/90 px-4 py-3 text-xs text-[#94A3B8] flex items-center gap-2">
                Querying verified PostgreSQL match statistics
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 animate-bounce [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 animate-bounce [animation-delay:300ms]" />
                </span>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-white/[0.08] bg-navy-900/90 p-3 sm:p-4 flex items-center gap-2"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleVoice}
            aria-label="Ask with voice"
            className={listening ? 'border-rose-500 text-rose-400' : ''}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about top scorer, win probability, last over, economy…"
            disabled={askMutation.isPending}
            className="flex-1"
          />
          <Button type="submit" disabled={!question.trim() || askMutation.isPending}>
            <Send className="h-4 w-4" />
            Ask
          </Button>
        </form>
      </Card>
    </div>
  );
}

