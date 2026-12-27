import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  MessageSquare,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ChatMessage } from '@/lib/types';
import { cn, formatTimeShort } from '@/lib/utils';

type ChatFilter = 'all' | 'admins';

const QUICK_CHEERS = [
  'What a shot! 🔥',
  'Huge six! 🚀',
  'Need a wicket here!',
  'Great bowling! 👏',
];

const AVATAR_GRADIENTS = [
  'from-pitch-500 to-emerald-400',
  'from-sky-500 to-blue-400',
  'from-amber-400 to-orange-400',
  'from-violet-500 to-purple-400',
  'from-rose-500 to-pink-400',
  'from-cyan-400 to-teal-400',
];

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_GRADIENTS.length;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function FanChatPanel({
  matchId,
  liveMessages,
  deletedIds,
  heightClass = 'h-[580px]',
}: {
  matchId: string;
  liveMessages: ChatMessage[];
  deletedIds?: Set<string>;
  heightClass?: string;
}) {
  const { user } = useAuthStore();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  const chatQuery = useQuery({
    queryKey: ['chat', matchId],
    queryFn: () => api.getChatMessages(matchId, 100),
  });

  // Merge API history + local instant sent messages + live WebSocket messages (deduped by id)
  const mergedMap = new Map<string, ChatMessage>();
  for (const msg of chatQuery.data?.messages ?? []) mergedMap.set(msg.id, msg);
  for (const msg of localMessages) mergedMap.set(msg.id, msg);
  for (const msg of liveMessages) mergedMap.set(msg.id, msg);

  const allMessages = Array.from(mergedMap.values())
    .filter((m) => m.user.name !== 'Krikbuzz AI' && !deletedIds?.has(m.id))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const visibleMessages =
    filter === 'admins'
      ? allMessages.filter((m) => m.user.role === 'ADMIN')
      : allMessages;

  useEffect(() => {
    const added = visibleMessages.length - prevCountRef.current;
    prevCountRef.current = visibleMessages.length;

    if (added > 0 && scrollContainerRef.current) {
      if (isAtBottom) {
        scrollContainerRef.current.scrollTo({
          top: scrollContainerRef.current.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        setUnreadCount((prev) => prev + added);
      }
    }
  }, [visibleMessages.length, isAtBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    setIsAtBottom(nearBottom);
    if (nearBottom) setUnreadCount(0);
  };

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setIsAtBottom(true);
    setUnreadCount(0);
  };

  const sendMutation = useMutation({
    mutationFn: (value: string) => api.postChatMessage(matchId, value),
    onSuccess: (res) => {
      setText('');
      setInlineError(null);
      if (res.message) {
        setLocalMessages((prev) => {
          if (prev.some((m) => m.id === res.message.id)) return prev;
          return [...prev, res.message];
        });
      }
      setTimeout(scrollToBottom, 50);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setInlineError(err.message);
        if (err.status === 422) {
          toast.error('Blocked by AI moderation: keep chat respectful.');
        } else {
          toast.error(err.message);
        }
      } else {
        setInlineError('Could not send message. Please try again.');
      }
    },
  });

  const submitMessage = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || sendMutation.isPending) return;
    setInlineError(null);
    sendMutation.mutate(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMessage(text);
  };

  return (
    <Card className={cn('relative flex flex-col overflow-hidden border-white/[0.09]', heightClass)}>
      <CardHeader className="py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-pitch-500/15 text-pitch-400 border border-pitch-500/30">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-pitch-400 animate-pulse-live" />
          </div>
          <div>
            <CardTitle className="text-sm sm:text-base">Live Fan Chat</CardTitle>
            <p className="text-[10px] text-slate-400 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-0.5 text-pitch-400 font-semibold">
                <Zap className="h-3 w-3" aria-hidden="true" />
                5/10s limit
              </span>
              <span>·</span>
              <ShieldCheck className="h-3 w-3 text-sky-300" aria-hidden="true" />
              <span>Moderated</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Filter chat messages">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'admins', label: 'Hosts' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition-colors',
                filter === tab.id
                  ? 'bg-pitch-500/20 text-pitch-400'
                  : 'text-slate-400 hover:bg-navy-800 hover:text-white'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="relative flex flex-1 flex-col gap-3 p-4 overflow-hidden">
        {unreadCount > 0 && !isAtBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute bottom-28 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full bg-pitch-500 px-3.5 py-1.5 text-xs font-bold text-navy-950 shadow-lg shadow-pitch-500/30 hover:bg-pitch-400 transition-all"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            {unreadCount} new {unreadCount === 1 ? 'message' : 'messages'}
          </button>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto space-y-3 pr-1"
          role="log"
          aria-live="polite"
          aria-label="Fan chat messages"
        >
          {chatQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-3/4" />
              <Skeleton className="h-14 w-2/3 ml-auto" />
              <Skeleton className="h-14 w-4/5" />
            </div>
          ) : visibleMessages.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title={filter === 'admins' ? 'No host messages yet' : 'No messages yet'}
              description={
                filter === 'admins'
                  ? 'Switch to All to see the full fan conversation.'
                  : 'Kick off the stadium hype! (Up to 5 messages / 10s)'
              }
            />
          ) : (
            visibleMessages.map((msg) => {
              const isMe = user?.id === msg.user.id;
              const isAdmin = msg.user.role === 'ADMIN';
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex items-start gap-2.5 animate-slide-in',
                    isMe && 'flex-row-reverse'
                  )}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold text-navy-950 shadow-md',
                      isAdmin
                        ? 'bg-gradient-to-br from-amber-300 to-orange-400 ring-2 ring-amber-400/40'
                        : `bg-gradient-to-br ${getAvatarGradient(msg.user.name)}`
                    )}
                  >
                    {getInitials(msg.user.name)}
                  </div>

                  <div
                    className={cn(
                      'rounded-2xl px-3.5 py-2.5 text-sm border max-w-[85%]',
                      isAdmin
                        ? 'bg-amber-400/10 border-amber-400/30 text-amber-50'
                        : isMe
                          ? 'bg-pitch-500/15 border-pitch-500/35 text-white'
                          : 'bg-navy-900/85 border-white/[0.07] text-slate-200'
                    )}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className="text-xs font-bold text-white">
                        {isMe ? 'You' : msg.user.name}
                      </span>
                      {isAdmin && (
                        <Badge variant="warning" className="py-0 px-1.5 text-[9px]">
                          Host
                        </Badge>
                      )}
                      <span className="text-[10px] text-slate-500 ml-auto tabular-nums">
                        {formatTimeShort(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed break-words">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {inlineError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{inlineError}</span>
          </div>
        )}

        {user ? (
          <div className="space-y-2.5 pt-1">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Quick cheer messages">
              {QUICK_CHEERS.map((cheer) => (
                <button
                  key={cheer}
                  type="button"
                  disabled={sendMutation.isPending}
                  onClick={() => submitMessage(cheer)}
                  className="shrink-0 rounded-full border border-navy-700 bg-navy-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-pitch-500/50 hover:text-pitch-400 transition-colors disabled:opacity-50"
                >
                  {cheer}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Join the stadium roar…"
                aria-label="Chat message"
                maxLength={300}
                disabled={sendMutation.isPending}
              />
              <Button
                type="submit"
                size="icon"
                className="h-11 w-11 shrink-0 rounded-xl"
                disabled={sendMutation.isPending || !text.trim()}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>

            <div className="flex items-center justify-between px-1 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1 text-pitch-400 font-medium">
                <Zap className="h-3 w-3" aria-hidden="true" />
                Up to 5 messages per 10 seconds · AI moderated
              </span>
              <span className={cn('tabular-nums', text.length > 260 && 'text-amber-300')}>
                {text.length}/300
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-navy-700 bg-navy-900/70 px-3.5 py-2.5 text-xs text-slate-300">
            <span>Sign in to join live stadium chat.</span>
            <Link to="/login">
              <Button size="sm">Login</Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
