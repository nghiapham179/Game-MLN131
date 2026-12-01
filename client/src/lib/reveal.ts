import { useEffect, useMemo, useRef, useState } from 'react';
import { CLASS_BY_ID } from '../../../shared/classes';
import type { ClassId, RevealEvent, RevealResult } from '../../../shared/types';

export interface Step {
  events: RevealEvent[];
  ms: number;
  kind: 'answer' | RevealEvent['type'];
}

/** Nhịp đầu: lật đáp án. Sau đó: từng đòn → phản đòn → tự mất máu (gộp) → hồi máu (gộp) → khiên → bị loại. */
export function buildSteps(r: RevealResult, reduced: boolean): Step[] {
  const k = reduced ? 0.6 : 1;
  const steps: Step[] = [{ events: [], ms: 1600 * k, kind: 'answer' }];
  const by = (t: RevealEvent['type']) => r.events.filter((e) => e.type === t);
  for (const e of by('hit')) steps.push({ events: [e], ms: 760 * k, kind: 'hit' });
  for (const e of by('reflect')) steps.push({ events: [e], ms: 680 * k, kind: 'reflect' });
  if (by('self').length) steps.push({ events: by('self'), ms: 1000 * k, kind: 'self' });
  if (by('heal').length) steps.push({ events: by('heal'), ms: 900 * k, kind: 'heal' });
  for (const e of by('tach-ra-armed')) steps.push({ events: [e], ms: 1100 * k, kind: 'tach-ra-armed' });
  for (const e of by('eliminated')) steps.push({ events: [e], ms: 1300 * k, kind: 'eliminated' });
  return steps;
}

function applyEvent(hp: Partial<Record<ClassId, number>>, e: RevealEvent) {
  const sub = (id: ClassId, n: number) => (hp[id] = (hp[id] ?? 0) - n);
  if (e.type === 'hit') sub(e.to, e.amount);
  else if (e.type === 'reflect') sub(e.to, e.amount);
  else if (e.type === 'self') sub(e.team, e.amount);
  else if (e.type === 'heal') hp[e.team] = (hp[e.team] ?? 0) + e.amount;
}

/**
 * Phát lại kết quả theo từng nhịp. `step` = số nhịp đã diễn xong (-1 = chưa bắt đầu).
 * Trả về máu hiển thị tại thời điểm đó.
 */
export function useRevealPlayback(reveal: RevealResult | null, reduced: boolean, onStep?: (s: Step) => void) {
  const key = reveal ? JSON.stringify([reveal.correct, reveal.hpAfter, reveal.events.length]) : '';
  const steps = useMemo(() => (reveal ? buildSteps(reveal, reduced) : []), [key, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const [step, setStep] = useState(-1);
  const cb = useRef(onStep);
  cb.current = onStep;

  useEffect(() => {
    if (!reveal) {
      setStep(-1);
      return;
    }
    setStep(0);
    cb.current?.(steps[0]);
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i++;
      if (i >= steps.length + 1) return;
      setStep(i);
      if (steps[i]) cb.current?.(steps[i]);
      timer = setTimeout(tick, steps[i]?.ms ?? 0);
    };
    timer = setTimeout(tick, steps[0].ms);
    return () => clearTimeout(timer);
  }, [key, steps]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = !!reveal && step >= steps.length;
  const current = step >= 0 && step < steps.length ? steps[step] : null;

  const displayHp = useMemo(() => {
    if (!reveal) return null;
    if (done) return reveal.hpAfter;
    const hp = { ...reveal.hpBefore };
    for (let i = 1; i <= Math.min(step, steps.length - 1); i++) steps[i].events.forEach((e) => applyEvent(hp, e));
    for (const id of Object.keys(hp) as ClassId[]) hp[id] = Math.max(0, hp[id]!);
    return hp;
  }, [reveal, step, steps, done]);

  return { step, steps, current, done, displayHp, answerShown: step >= 0 };
}

export function describe(e: RevealEvent): string {
  const n = (id: ClassId) => CLASS_BY_ID[id].name;
  switch (e.type) {
    case 'hit': {
      const extra =
        e.mitigated === 'tach-ra'
          ? ' · Tách ra độc lập: miễn đòn!'
          : e.mitigated === 'lien-hiep'
            ? ` · Liên hiệp lại: giảm từ ${e.raw}`
            : e.bonus === 'tu-quyet'
              ? ' · Hoàn hảo: chí mạng ×1.5'
              : e.bonus === 'binh-dang'
                ? ' · Không phân biệt lớn – nhỏ: +30%'
                : e.autoTarget
                  ? ' · tự chọn mục tiêu'
                  : '';
      return `${n(e.from)} tấn công ${n(e.to)} −${e.amount}${extra}`;
    }
    case 'reflect':
      return `Ý Thức Tộc Người phản đòn ${n(e.to)} −${e.amount}`;
    case 'self':
      return 'Chọn sai, tự mất máu';
    case 'heal':
      return 'Trả lời hoàn hảo, hồi máu';
    case 'tach-ra-armed':
      return 'Xu Hướng Tách Ra nạp khiên: miễn đòn ở câu sau';
    case 'eliminated':
      return `${n(e.team)} bị loại!`;
  }
}
