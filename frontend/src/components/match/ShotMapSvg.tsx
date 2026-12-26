import { useState } from 'react';
import { Crosshair, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ShotMapData, ShotMarker } from '@/lib/types';

const REGION_LABELS: Array<{ label: string; x: number; y: number }> = [
  { label: 'Straight', x: 50, y: 12 },
  { label: 'Long Off', x: 30, y: 17 },
  { label: 'Extra Cover', x: 15, y: 29 },
  { label: 'Cover', x: 11, y: 45 },
  { label: 'Point', x: 15, y: 63 },
  { label: 'Third Man', x: 26, y: 80 },
  { label: 'Fine Leg', x: 74, y: 80 },
  { label: 'Square Leg', x: 86, y: 62 },
  { label: 'Midwicket', x: 86, y: 40 },
  { label: 'Long On', x: 70, y: 17 },
];

export function ShotMapSvg({
  data,
  compact = false,
}: {
  data: ShotMapData | null | undefined;
  compact?: boolean;
}) {
  const [selected, setSelected] = useState<ShotMarker | null>(null);

  if (!data) {
    return (
      <div className="rounded-2xl border border-white/[0.07] bg-navy-850/90 p-5 animate-pulse h-64" />
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl border border-[#334155] bg-[#0D1117] p-3 sm:p-4 overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <Crosshair className="h-4 w-4 text-pitch-400" aria-hidden="true" />
            Top-Down Shot Map
          </div>
          <Badge variant="warning" className="text-[10px] gap-1">
            <Info className="h-3 w-3" aria-hidden="true" />
            Simulated Demo Coordinates
          </Badge>
        </div>

        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label="Interactive cricket ground shot map showing simulated shot placements"
          className={compact ? 'w-full max-w-[300px] mx-auto' : 'w-full max-w-[440px] mx-auto'}
        >
          {/* Outer stadium oval */}
          <circle cx="50" cy="50" r="48" fill="#0B3022" stroke="#22C55E" strokeOpacity="0.65" strokeWidth="0.65" />
          {/* Boundary rope */}
          <circle cx="50" cy="50" r="41.5" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.6" strokeDasharray="1.8 1.5" />
          {/* 30-yard circle */}
          <circle cx="50" cy="50" r="23" fill="rgba(34,197,94,0.08)" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" strokeDasharray="1.2 1.2" />

          {/* Region sector divider lines */}
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1="50"
                y1="50"
                x2={(50 + Math.cos(rad) * 41.5).toFixed(1)}
                y2={(50 + Math.sin(rad) * 41.5).toFixed(1)}
                stroke="rgba(255,255,255,0.09)"
                strokeWidth="0.3"
              />
            );
          })}

          {/* Pitch strip */}
          <rect x="48.3" y="42" width="3.4" height="16" rx="0.6" fill="#D4B483" opacity="0.9" />
          <line x1="48" y1="43.5" x2="52" y2="43.5" stroke="#fff" strokeWidth="0.3" />
          <line x1="48" y1="56.5" x2="52" y2="56.5" stroke="#fff" strokeWidth="0.3" />

          {/* Shot trails */}
          {data.markers.map((marker) => {
            const strokeColor = marker.isSix
              ? '#818CF8'
              : marker.isBoundary
                ? '#38BDF8'
                : '#4ADE80';
            return (
              <g
                key={marker.id}
                onClick={() => setSelected(marker)}
                className="cursor-pointer"
              >
                <line
                  x1="50"
                  y1="50"
                  x2={marker.x}
                  y2={marker.y}
                  stroke={strokeColor}
                  strokeOpacity={marker.isSix || marker.isBoundary ? 0.55 : 0.35}
                  strokeWidth={marker.isSix ? 0.75 : marker.isBoundary ? 0.55 : 0.35}
                />
                <circle
                  cx={marker.x}
                  cy={marker.y}
                  r={marker.isSix ? 2.1 : marker.isBoundary ? 1.7 : 1.15}
                  fill={strokeColor}
                  stroke="#080D16"
                  strokeWidth="0.35"
                >
                  <title>{`${marker.over}.${marker.ball} · ${marker.batsman} · ${marker.runs} run(s) (${marker.region})`}</title>
                </circle>
              </g>
            );
          })}

          {/* Region Labels */}
          {!compact &&
            REGION_LABELS.map((r) => (
              <text
                key={r.label}
                x={r.x}
                y={r.y}
                textAnchor="middle"
                fill="rgba(248,250,252,0.72)"
                fontSize="2.7"
                fontWeight="600"
              >
                {r.label}
              </text>
            ))}
        </svg>

        {/* Legend */}
        <div className="flex items-center justify-center gap-4 mt-3 text-[11px] font-semibold text-[#94A3B8] flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-pitch-500" />
            1–3 Runs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-blue" />
            Four (4)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-purple" />
            Six (6)
          </span>
        </div>

        {selected && (
          <div className="mt-3 rounded-xl border border-pitch-500/30 bg-navy-900/95 p-3 flex items-start justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-white">
                Over {selected.over}.{selected.ball} · {selected.batsman} —{' '}
                <span className={selected.isSix ? 'text-brand-purple' : selected.isBoundary ? 'text-brand-blue' : 'text-pitch-400'}>
                  {selected.runs} run{selected.runs === 1 ? '' : 's'} ({selected.region})
                </span>
              </p>
              <p className="text-[#94A3B8]">{selected.commentary}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-[11px] text-[#94A3B8] hover:text-white shrink-0"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Region Breakdown Table */}
      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {data.regions.map((r) => (
            <div
              key={r.region}
              className="rounded-xl border border-white/[0.06] bg-navy-900/80 p-2.5 text-center"
            >
              <p className="text-[11px] font-semibold text-slate-200 truncate">{r.region}</p>
              <p className="text-lg font-extrabold text-pitch-400 tabular-nums mt-0.5">
                {r.runs}
              </p>
              <p className="text-[10px] text-[#94A3B8] tabular-nums">
                {r.shots} shot{r.shots === 1 ? '' : 's'} · {r.fours}×4 · {r.sixes}×6
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

