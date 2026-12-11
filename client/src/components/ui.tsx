import { Pause } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

export function TimerRing({ ms, total, size = 84, paused = false }: { ms: number; total: number; size?: number; paused?: boolean }) {
  const secs = Math.ceil(ms / 1000);
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.max(0, Math.min(1, ms / total)) : 0;
  const urgent = secs <= 5 && secs > 0 && !paused;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`Còn ${secs} giây`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(60 35 20 / 0.12)" strokeWidth={6} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={urgent ? 'var(--color-bad)' : 'var(--color-army)'}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 250ms linear, stroke 200ms ease' }}
        />
      </svg>
      <span
        className="tabular absolute inset-0 grid place-items-center font-display font-bold"
        style={{ fontSize: size * 0.36, color: urgent ? 'var(--color-bad)' : undefined }}
      >
        {paused ? <Pause size={size * 0.34} fill="currentColor" /> : secs}
      </span>
    </div>
  );
}

export function Panel({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`rounded-2xl border border-line bg-surface ${className}`} style={style}>
      {children}
    </div>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" width={compact ? 28 : 40} height={compact ? 28 : 40} />
      <div className="leading-tight">
        <div className={`font-display font-semibold uppercase tracking-[0.06em] ${compact ? 'text-base' : 'text-xl'}`}>Lịch sử Đảng · VNR202</div>
        {!compact && <div className="text-sm text-muted">Nhóm 6 · Kháng chiến chống thực dân Pháp (1946–1954)</div>}
      </div>
    </div>
  );
}
