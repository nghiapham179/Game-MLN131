/**
 * Ô chữ. Mỗi từ một nhóm ô, tự xuống dòng giữa các từ. `size` theo em của phần tử cha
 * để màn chiếu và điện thoại dùng chung.
 */
export function Slots({ slots, solved = false, className = '' }: { slots: (string | null)[][]; solved?: boolean; className?: string }) {
  const letters = slots.reduce((n, w) => n + w.length, 0);
  return (
    <div className={`flex flex-wrap justify-center gap-x-[0.9em] gap-y-[0.35em] ${className}`} role="img" aria-label={solved ? `Đáp án: ${slots.map((w) => w.join('')).join(' ')}` : `Ô chữ ${letters} chữ cái, ${slots.length} từ`}>
      {slots.map((word, wi) => (
        <div key={wi} className="flex gap-[0.22em]">
          {word.map((c, ci) => (
            <span
              key={`${ci}-${c ?? ''}`}
              className={`grid h-[1.6em] w-[1.35em] place-items-center rounded-[0.22em] border-[0.06em] font-display font-bold leading-none ${c ? 'rise' : ''}`}
              style={{
                borderColor: c ? (solved ? 'var(--color-good)' : 'var(--color-gold)') : 'var(--color-line-strong)',
                background: c ? (solved ? 'rgb(60 203 127 / 0.16)' : 'rgb(245 184 61 / 0.16)') : 'rgb(0 0 0 / 0.28)',
                color: c ? (solved ? 'var(--color-good)' : 'var(--color-gold)') : 'transparent',
                animationDelay: solved ? `${(wi * 4 + ci) * 45}ms` : undefined,
              }}
            >
              {c ?? '·'}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
