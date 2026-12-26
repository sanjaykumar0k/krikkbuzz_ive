import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Bot,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  User,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

interface ConversationItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'Who is currently batting?',
  'What is the current partnership?',
  'Who scored the most boundaries?',
];

export function AskMatchPanel({
  matchId,
  heightClass = 'h-[580px]',
}: {
  matchId: string;
  heightClass?: string;
}) {
  const [question, setQuestion] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [history, setHistory] = useState<ConversationItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything by typing or using the microphone! All answers are strictly grounded in verified PostgreSQL match statistics.',
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (q: string) => api.askMatch(matchId, q),
    onSuccess: (res) => {
      setHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
        },
      ]);
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not reach Ask the Match assistant.';
      toast.error(msg);
      setHistory((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Sorry, an error occurred: ${msg}`,
        },
      ]);
    },
  });

  const submitQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || askMutation.isPending) return;
    setHistory((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setQuestion('');
    askMutation.mutate(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitQuestion(question);
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      toast.error('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setQuestion(transcript);
        toast.success(`Heard: "${transcript}"`);
        submitQuestion(transcript);
      }
    };

    recognition.onerror = () => {
      setListening(false);
      toast.error('Could not capture voice input. Please try again.');
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const speakAnswer = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast.error('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <Card className={cn('flex flex-col border-white/[0.09]', heightClass)}>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-pitch-400" aria-hidden="true" />
          <CardTitle>Ask the Match AI</CardTitle>
        </div>
        <Badge variant="success">DB-Grounded · Voice</Badge>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 p-4 overflow-hidden">
        <div
          className="flex gap-1.5 overflow-x-auto pb-1 shrink-0"
          role="group"
          aria-label="Suggested match questions"
        >
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => submitQuestion(q)}
              disabled={askMutation.isPending}
              className="shrink-0 rounded-full border border-navy-700 bg-navy-900/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:border-pitch-500/60 hover:text-pitch-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500 transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <div
          className="flex-1 overflow-y-auto space-y-3 pr-1"
          role="log"
          aria-live="polite"
          aria-label="Ask the Match conversation history"
        >
          {history.map((item) => (
            <div
              key={item.id}
              className={cn(
                'flex items-start gap-2.5 max-w-[92%]',
                item.role === 'user' && 'ml-auto flex-row-reverse'
              )}
            >
              <div
                aria-hidden="true"
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
                  item.role === 'assistant'
                    ? 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400'
                    : 'border-navy-600 bg-navy-800 text-slate-200'
                )}
              >
                {item.role === 'assistant' ? (
                  <Bot className="h-4 w-4" />
                ) : (
                  <User className="h-4 w-4" />
                )}
              </div>
              <div
                className={cn(
                  'rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed border space-y-1.5',
                  item.role === 'assistant'
                    ? 'bg-navy-900/80 border-white/[0.06] text-slate-200'
                    : 'bg-pitch-500/15 border-pitch-500/30 text-white'
                )}
              >
                <p>{item.text}</p>
                {item.role === 'assistant' && item.id !== 'welcome' && (
                  <button
                    type="button"
                    onClick={() => speakAnswer(item.text)}
                    aria-label="Read answer aloud"
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-pitch-400 transition-colors"
                  >
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    Listen
                  </button>
                )}
              </div>
            </div>
          ))}
          {askMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-slate-400 px-2" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-pitch-400" aria-hidden="true" />
              Checking verified match stats…
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={listening ? 'Listening… speak your question' : 'Ask: Who is the top scorer?'}
            aria-label="Ask a question about the live match"
            maxLength={300}
            disabled={askMutation.isPending}
          />
          <Button
            type="button"
            variant={listening ? 'danger' : 'secondary'}
            size="icon"
            className={cn('h-11 w-11 shrink-0 rounded-xl', listening && 'animate-pulse')}
            onClick={toggleVoiceInput}
            aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
            aria-pressed={listening}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button
            type="submit"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-xl"
            disabled={askMutation.isPending || question.trim().length < 2}
            aria-label="Ask AI assistant"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
