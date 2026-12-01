/**
 * Chấm bài cho hai dạng câu và quy về "ý" để engine tính sát thương như cũ.
 * - sort: xếp từng thẻ vào đúng nhóm. Xếp đúng hết = SORT_UNITS đòn, dù câu có bao nhiêu thẻ.
 * - fill: điền từ khoá. Đúng = FILL_WEIGHT đòn, sai = một ý sai, bỏ trống = không tính.
 * Ý sai chỉ trừ máu khi `wrong` của vòng > 0 (hiện đặt 0: sai không bị trừ).
 */
import type { Answer, ClassId, GradedAnswer } from '../../../shared/types';

export interface SortQuestion {
  id: string;
  round: number;
  kind: 'sort';
  prompt: string;
  buckets: string[];
  items: { text: string; bucket: number }[];
  explain: string;
}

export interface FillQuestion {
  id: string;
  round: number;
  kind: 'fill';
  /** Chỗ trống viết là ___ */
  prompt: string;
  /** Các cách viết được chấp nhận. Phần tử đầu là đáp án hiển thị. */
  answers: string[];
  explain: string;
}

export type QuestionDef = SortQuestion | FillQuestion;

/** Xếp đúng hết các thẻ tương đương bao nhiêu đòn. */
export const SORT_UNITS = 3;
/** Điền đúng tương đương bao nhiêu đòn. */
export const FILL_WEIGHT = 3;

type Round = { hit: number; wrong: number };

/** Sát thương mỗi "ý" của câu này (câu nhiều thẻ thì mỗi thẻ nhẹ hơn). */
export function unitDamage(q: QuestionDef, base: Round): Round {
  if (q.kind === 'fill') return base;
  const scale = SORT_UNITS / q.items.length;
  return { hit: base.hit * scale, wrong: base.wrong * scale };
}

/** Bỏ dấu, chữ thường, bỏ ký tự thừa: "Đa  dạng!" → "da dang". */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function distance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Chấp nhận gõ không dấu và sai 1 ký tự với từ từ 5 ký tự trở lên. */
export function fillMatches(q: FillQuestion, text: string): boolean {
  const t = normalizeText(text);
  if (!t) return false;
  return q.answers.some((a) => {
    const n = normalizeText(a);
    return t === n || (n.length >= 5 && distance(t, n) <= 1);
  });
}

export function prepareQuestion(q: QuestionDef, shuffle: <T>(a: T[]) => T[]): QuestionDef {
  return q.kind === 'sort' ? { ...q, items: shuffle(q.items) } : q;
}

export function gradeQuestion(
  q: QuestionDef,
  answers: Partial<Record<ClassId, Answer>>,
  base: Round,
): { graded: Partial<Record<ClassId, GradedAnswer>>; correct: number[]; round: Round } {
  const graded: Partial<Record<ClassId, GradedAnswer>> = {};
  const round = unitDamage(q, base);

  if (q.kind === 'sort') {
    const n = q.items.length;
    const correct = q.items.map((_, i) => i);
    for (const [id, a] of Object.entries(answers) as [ClassId, Answer][]) {
      const choices: number[] = [];
      q.items.forEach((item, i) => {
        const b = a.placements?.[i];
        if (b === null || b === undefined) return;
        choices.push(b === item.bucket ? i : n + i);
      });
      graded[id] = { choices, target: a.target };
    }
    return { graded, correct, round };
  }

  const correct = Array.from({ length: FILL_WEIGHT }, (_, i) => i);
  for (const [id, a] of Object.entries(answers) as [ClassId, Answer][]) {
    const text = (a.text ?? '').trim();
    graded[id] = { choices: !text ? [] : fillMatches(q, text) ? [...correct] : [FILL_WEIGHT], target: a.target };
  }
  return { graded, correct, round };
}
