import { useEffect, useRef } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { Ball, Match } from '@/lib/types';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let currY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = `${line}${words[i]} `;
    if (ctx.measureText(testLine).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currY);
      line = `${words[i]} `;
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currY);
}

export function MomentCardModal({
  open,
  onClose,
  match,
  ball,
}: {
  open: boolean;
  onClose: () => void;
  match: Match;
  ball: Ball | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;

    // Rich stadium gradient background
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#060B17');
    bg.addColorStop(0.55, '#0D1B35');
    bg.addColorStop(1, '#04291E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle accent orb
    const isWicket = Boolean(ball?.isWicket);
    const isSix = ball?.runs === 6 && ball.extraType === 'NONE';
    const accent = isWicket ? '#F43F5E' : isSix ? '#FBBF24' : '#10B981';

    const rad = ctx.createRadialGradient(w * 0.85, h * 0.15, 20, w * 0.85, h * 0.15, 420);
    rad.addColorStop(0, `${accent}44`);
    rad.addColorStop(1, 'transparent');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Frame border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    // Brand header
    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText('KRIKBUZZ LIVE', 96, 128);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText('MATCH MOMENT CARD', 96, 168);

    // Moment pill
    const momentText = isWicket
      ? 'WICKET!'
      : isSix
        ? 'MASSIVE SIX!'
        : ball?.runs === 4 && ball.extraType === 'NONE'
          ? 'CRACKING FOUR!'
          : 'LIVE UPDATE';
    ctx.fillStyle = accent;
    ctx.font = '900 72px Inter, sans-serif';
    ctx.fillText(momentText, 96, 290);

    // Match title
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 32px Inter, sans-serif';
    ctx.fillText(match.name, 96, 365);

    // Giant score
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 128px Inter, sans-serif';
    ctx.fillText(`${match.currentScore}/${match.wickets}`, 96, 520);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 42px Inter, sans-serif';
    ctx.fillText(`${match.battingTeam} · (${match.overs} ov) · RR ${match.runRate.toFixed(2)}`, 96, 585);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 650);
    ctx.lineTo(w - 96, 650);
    ctx.stroke();

    // Commentary quote
    if (ball) {
      ctx.fillStyle = accent;
      ctx.font = '700 28px Inter, sans-serif';
      ctx.fillText(`Over ${ball.over}.${ball.ball} · ${ball.bowler} to ${ball.batsman}`, 96, 715);

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '500 38px Inter, sans-serif';
      wrapText(ctx, `"${ball.commentary}"`, 96, 785, w - 192, 54);
    } else {
      ctx.fillStyle = '#F1F5F9';
      ctx.font = '500 36px Inter, sans-serif';
      ctx.fillText('Every Ball. Every Moment. Live.', 96, 740);
    }

    // Footer
    ctx.fillStyle = '#64748B';
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText('krikbuzz.live · Share on WhatsApp & Instagram', 96, h - 96);
  }, [open, match, ball]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `krikbuzz-moment-${match.id}-seq-${ball?.seq ?? 'live'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast.success('Moment card downloaded as PNG!');
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (blob && navigator.share && navigator.canShare) {
        const file = new File([blob], 'krikbuzz-moment.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${match.battingTeam} ${match.currentScore}/${match.wickets}`,
            text: ball?.commentary || match.name,
            files: [file],
          });
          return;
        }
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Share Match Moment Card"
    >
      <div className="glass-card w-full max-w-md rounded-3xl p-5 space-y-4 border border-white/15">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold text-white">
            Share Moment Card
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full rounded-2xl border border-white/10 shadow-2xl"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={handleDownload}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PNG
          </Button>
          <Button onClick={() => void handleShare()}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share Card
          </Button>
        </div>
      </div>
    </div>
  );
}

