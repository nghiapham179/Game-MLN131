import { Pause, Wifi, WifiOff } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { CLASS_BY_ID } from '../../../shared/classes';
import type { ClassId } from '../../../shared/types';
import { CLASS_STYLE } from '../lib/classStyle';
import type { Status } from '../lib/game';

export function ClassIcon({ id, size = 40, dim = false }: { id: ClassId; size?: number; dim?: boolean }) {
  const st = CLASS_STYLE[id];
  const Icon = st.icon;
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full"
      style={{
        width: size,
        height: size,
        background: st.soft,
        color: st.color,
        boxShadow: `inset 0 0 0 1.5px ${st.color}55`,
        filter: dim ? 'grayscale(1) brightness(0.7)' : undefined,
        transition: 'filter 600ms ease',
      }}
    >
      <Icon size={size * 0.52} strokeWidth={2.2} />
    </span>
  );
}

export function HpBar({
  hp,
  max,
  color,
  height = 12,
  ghost = true,
}: {
  hp: number;
  max: number;
  color: string;
  height?: number;
  ghost?: boolean;
}) {
  const ratio = Math.max(0, Math.min(1, hp / max));
  const low = ratio <= 0.3;
  return (
    <div
      className="relative w-full overflow-hidden rounded-full bg-black/40"
      style={{ height, boxShadow: 'inset 0 0 0 1px rgb(255 230 200 / 0.08)' }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={hp}
      aria-label="Máu"
    >
      {ghost && (
        <div className="hp-ghost absolute inset-0 rounded-full bg-white/35" style={{ transform: `scaleX(${ratio})` }} />
      )}
      <div
        className="hp-fill absolute inset-0 rounded-full"
        style={{
          transform: `scaleX(${ratio})`,
          background: low ? 'linear-gradient(90deg,#ff5a5f,#ff8a5f)' : `linear-gradient(90deg, ${color}, ${color}cc)`,
        }}
      />
    </div>
  );
}

export function TimerRing({ ms, total, size = 84, paused = false }: { ms: number; total: number; size?: number; paused?: boolean }) {
  const secs = Math.ceil(ms / 1000);
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.max(0, Math.min(1, ms / total)) : 0;
  const urgent = secs <= 5 && secs > 0 && !paused;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`Còn ${secs} giây`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 230 200 / 0.12)" strokeWidth={6} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={urgent ? 'var(--color-bad)' : 'var(--color-gold)'}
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

export function ConnectionPill({ status }: { status: Status }) {
  if (status === 'online') return null;
  return (
    <div className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-bad px-4 py-2 text-sm font-semibold text-white shadow-lg">
      {status === 'connecting' ? <Wifi size={16} /> : <WifiOff size={16} />}
      {status === 'connecting' ? 'Đang kết nối…' : status === 'denied' ? 'Sai mã người dẫn' : 'Mất kết nối, đang thử lại…'}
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

export function ClassName({ id, className = '' }: { id: ClassId; className?: string }) {
  return (
    <span className={className} style={{ color: CLASS_STYLE[id].color }}>
      {CLASS_BY_ID[id].name}
    </span>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" width={compact ? 28 : 40} height={compact ? 28 : 40} />
      <div className="leading-tight">
        <div className={`font-display font-bold tracking-wide ${compact ? 'text-base' : 'text-xl'}`}>Đấu trường Dân tộc</div>
        {!compact && <div className="text-sm text-muted">MLN131 · Dân tộc trong thời kỳ quá độ lên CNXH</div>}
      </div>
    </div>
  );
}
