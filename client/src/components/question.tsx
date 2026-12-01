import { Check, Crosshair, HeartPulse, Layers, PenLine, QrCode, Skull, Trophy, X } from 'lucide-react';
import type { ReactNode } from 'react';

/** Màu riêng cho từng nhóm thẻ. Xanh lá / đỏ để dành cho đúng / sai nên không dùng ở đây. */
const BUCKET_COLORS = ['#f5b83d', '#5fb4ff', '#c08cff', '#ff8fb1', '#7fd8e8'];
export const bucketColor = (i: number) => BUCKET_COLORS[i % BUCKET_COLORS.length];

/** 2.5 → "2,5" */
export const fmt = (n: number) => String(n).replace('.', ',');

/** Tách chỗ trống ___ trong đề điền từ, hiện ô trống hoặc đáp án. */
export function PromptText({ prompt, answer, blankClass = '' }: { prompt: string; answer?: string; blankClass?: string }) {
  const parts = prompt.split('___');
  if (parts.length === 1) return <>{prompt}</>;
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 &&
            (answer ? (
              <span className={`rise mx-1 rounded-lg bg-good/20 px-2 text-good ${blankClass}`}>{answer}</span>
            ) : (
              <span className={`mx-1 inline-block min-w-[4em] border-b-4 border-dotted border-gold align-baseline ${blankClass}`} aria-label="chỗ trống">
                &nbsp;
              </span>
            ))}
        </span>
      ))}
    </>
  );
}

export function BucketChip({ index, label, size = 'md' }: { index: number; label: string; size?: 'sm' | 'md' | 'lg' | 'em' }) {
  const c = bucketColor(index);
  // 'em': cỡ theo chữ của phần tử cha (dùng khi bảng thẻ tự thu nhỏ cho vừa màn chiếu)
  const pad =
    size === 'lg' ? 'px-4 py-1.5 text-[clamp(0.95rem,1.2vw,1.35rem)]' : size === 'sm' ? 'px-2 py-0.5 text-xs' : size === 'em' ? 'px-[0.6em] py-[0.15em] text-[0.85em]' : 'px-2.5 py-1 text-sm';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${pad}`} style={{ borderColor: `${c}99`, background: `${c}22`, color: c }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
}

export function Verdict({ ok, size = 20 }: { ok: boolean; size?: number }) {
  return ok ? (
    <Check size={size} strokeWidth={3} className="shrink-0 text-good" aria-label="đúng" />
  ) : (
    <X size={size} strokeWidth={3} className="shrink-0 text-bad" aria-label="sai" />
  );
}

/* ---------------- Luật chơi (trang đầu) ---------------- */

const RULES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <QrCode />, title: 'Vào trận', text: 'Mỗi đội 1 điện thoại: quét QR, nhập mã phòng, chọn 1 class. Mỗi class có máu, sát thương và kỹ năng riêng.' },
  { icon: <Layers />, title: 'Xếp thẻ', text: 'Mỗi câu 30 giây. Chạm vào nhóm đúng cho từng thẻ. Xếp sai không bị trừ máu, cứ mạnh dạn chọn.' },
  { icon: <PenLine />, title: 'Điền từ', text: 'Câu chốt cuối trận: gõ từ khoá còn thiếu. Gõ không dấu vẫn được tính.' },
  { icon: <Crosshair />, title: 'Tấn công', text: 'Mỗi thẻ đúng là một đòn vào đội bạn chọn. Càng đúng nhiều, đòn càng mạnh.' },
  { icon: <HeartPulse />, title: 'Hồi máu', text: 'Xếp đúng hết, không sai thẻ nào: được hồi máu.' },
  { icon: <Skull />, title: 'Bị loại', text: 'Hết máu thì bị loại, vẫn xem và trả lời để ôn bài nhưng không tính.' },
  { icon: <Trophy />, title: 'Chiến thắng', text: 'Đội trụ lại cuối cùng, hoặc nhiều máu nhất sau 8 câu.' },
];

export function RulesList({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  return (
    <ol className={`grid gap-x-6 ${compact ? 'gap-y-3' : 'gap-y-[1.1vh]'} ${className}`}>
      {RULES.map((r, i) => (
        <li key={r.title} className="rise flex items-start gap-3" style={{ animationDelay: `${120 + i * 50}ms` }}>
          <span
            aria-hidden
            className={`grid shrink-0 place-items-center rounded-xl bg-gold/15 text-gold ${compact ? 'h-9 w-9 [&>svg]:h-[18px] [&>svg]:w-[18px]' : 'h-[2.6vw] w-[2.6vw] min-h-9 min-w-9 [&>svg]:h-[1.3vw] [&>svg]:w-[1.3vw] [&>svg]:min-h-[18px] [&>svg]:min-w-[18px]'}`}
          >
            {r.icon}
          </span>
          <span className={compact ? 'text-sm leading-snug' : 'text-[clamp(0.9rem,1.15vw,1.4rem)] leading-snug'}>
            <span className="font-semibold text-fg">{r.title}. </span>
            <span className="text-muted">{r.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
