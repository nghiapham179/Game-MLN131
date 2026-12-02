/**
 * Game show đuổi hình bắt chữ chạy trên một màn hình: người dẫn bấm, khán giả giơ tay đoán.
 * Toàn bộ trạng thái nằm ở đây, dạng reducer thuần (thời điểm `now` truyền vào) để test được.
 */
import bankJson from '../../../server/data/questions.json';

export interface Question {
  id: string;
  /** Các hình ghép thành đáp án, theo thứ tự trái sang phải (tên file trong thư mục hinh/). */
  images: string[];
  /** Đáp án, ví dụ "Bình đẳng". */
  answer: string;
  /** Thẻ "Kiến thức" sau khi lật đáp án. */
  explain: string;
}

const bank = bankJson as unknown as { questions: Question[]; backups: Question[] };

export const SHOW = {
  answerSeconds: 60,
  /** Còn ngần này giây thì tự mở thêm một chữ cái. */
  hintsAtRemaining: [30, 15],
  extendSeconds: 15,
  /** Luôn chừa ít nhất ngần này chữ chưa mở khi người dẫn mở thêm gợi ý. */
  keepHidden: 2,
};

export const MAIN = bank.questions;
export const BACKUPS = bank.backups;
const BY_ID = new Map([...MAIN, ...BACKUPS].map((q) => [q.id, q]));
export const questionById = (id: string) => BY_ID.get(id) ?? MAIN[0];
export const imageUrls = (q: Question) => q.images.map((f) => `/hinh/${encodeURIComponent(f)}`);

export type Phase = 'cover' | 'question' | 'reveal' | 'end';

export interface ShowState {
  phase: Phase;
  /** Id các câu theo thứ tự chơi (câu dự phòng thay vào đúng vị trí). */
  order: string[];
  backupsUsed: number;
  index: number;
  /** Vị trí chữ cái sẽ mở làm gợi ý, theo thứ tự mở. */
  hints: number[];
  /** Số chữ đã mở. */
  opened: number;
  endsAt: number | null;
  /** Khi tạm dừng: số ms còn lại. */
  remainingMs: number | null;
  /** Lật đáp án vì hết giờ (không phải vì có người đoán đúng). */
  timeUp: boolean;
}

export type Action =
  | { type: 'start'; now: number }
  | { type: 'tick'; now: number }
  | { type: 'hint'; now: number }
  | { type: 'pause'; now: number }
  | { type: 'extend'; now: number }
  | { type: 'reveal'; now: number }
  | { type: 'next'; now: number }
  | { type: 'prev'; now: number }
  | { type: 'swapBackup'; now: number }
  | { type: 'restart' };

export function initialState(): ShowState {
  return {
    phase: 'cover',
    order: MAIN.map((q) => q.id),
    backupsUsed: 0,
    index: 0,
    hints: [],
    opened: 0,
    endsAt: null,
    remainingMs: null,
    timeUp: false,
  };
}

/** Vị trí các chữ cái (bỏ khoảng trắng). */
function letterPositions(answer: string): number[] {
  return [...answer.normalize('NFC').trim()].flatMap((c, i) => (c.trim() ? [i] : []));
}

/** Thứ tự mở chữ gợi ý: ngẫu nhiên, luôn chừa ít nhất `keepHidden` chữ. */
export function pickHints(answer: string, rng: () => number = Math.random): number[] {
  const pool = letterPositions(answer);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, pool.length - SHOW.keepHidden));
}

/** Ô chữ theo từ: mỗi ô là chữ in hoa đã mở hoặc null. */
export function buildSlots(answer: string, hints: number[], opened: number | 'all'): (string | null)[][] {
  const chars = [...answer.normalize('NFC').trim().toLocaleUpperCase('vi')];
  const shown = new Set(opened === 'all' ? chars.map((_, i) => i) : hints.slice(0, opened));
  const words: (string | null)[][] = [[]];
  chars.forEach((c, i) => {
    if (!c.trim()) {
      if (words[words.length - 1].length) words.push([]);
      return;
    }
    words[words.length - 1].push(shown.has(i) ? c : null);
  });
  return words.filter((w) => w.length);
}

export function remaining(s: ShowState, now: number): number {
  if (s.phase !== 'question') return 0;
  if (s.remainingMs !== null) return s.remainingMs;
  return Math.max(0, (s.endsAt ?? now) - now);
}

/** Số chữ tự mở theo thời gian còn lại. */
export function autoOpened(remainingMs: number): number {
  return SHOW.hintsAtRemaining.filter((sec) => remainingMs <= sec * 1000).length;
}

export const currentQuestion = (s: ShowState) => questionById(s.order[s.index]);

function begin(s: ShowState, index: number, now: number): ShowState {
  const q = questionById(s.order[index]);
  return {
    ...s,
    phase: 'question',
    index,
    hints: pickHints(q.answer),
    opened: 0,
    endsAt: now + SHOW.answerSeconds * 1000,
    remainingMs: null,
    timeUp: false,
  };
}

export function reduce(s: ShowState, a: Action): ShowState {
  switch (a.type) {
    case 'start':
      return s.phase === 'cover' || s.phase === 'end' ? begin({ ...initialState() }, 0, a.now) : s;
    case 'tick': {
      if (s.phase !== 'question' || s.remainingMs !== null) return s;
      const left = remaining(s, a.now);
      if (left <= 0) return { ...s, phase: 'reveal', endsAt: null, timeUp: true };
      const opened = Math.min(s.hints.length, Math.max(s.opened, autoOpened(left)));
      return opened === s.opened ? s : { ...s, opened };
    }
    case 'hint':
      if (s.phase !== 'question' || s.opened >= s.hints.length) return s;
      return { ...s, opened: s.opened + 1 };
    case 'pause': {
      if (s.phase !== 'question') return s;
      if (s.remainingMs !== null) return { ...s, endsAt: a.now + s.remainingMs, remainingMs: null };
      return { ...s, remainingMs: remaining(s, a.now), endsAt: null };
    }
    case 'extend': {
      if (s.phase !== 'question') return s;
      const ms = SHOW.extendSeconds * 1000;
      if (s.remainingMs !== null) return { ...s, remainingMs: s.remainingMs + ms };
      return { ...s, endsAt: Math.max(s.endsAt ?? a.now, a.now) + ms };
    }
    case 'reveal':
      return s.phase === 'question' ? { ...s, phase: 'reveal', endsAt: null, remainingMs: null, timeUp: false } : s;
    case 'next':
      if (s.phase === 'question') return reduce(s, { type: 'reveal', now: a.now });
      if (s.phase !== 'reveal') return s;
      return s.index + 1 >= s.order.length ? { ...s, phase: 'end' } : begin(s, s.index + 1, a.now);
    case 'prev':
      if (s.phase === 'end') return { ...s, phase: 'reveal', index: s.order.length - 1 };
      if (s.phase === 'question' || s.phase === 'reveal') return s.index > 0 ? begin(s, s.index - 1, a.now) : s;
      return s;
    case 'swapBackup': {
      if (s.phase !== 'question' || s.backupsUsed >= BACKUPS.length) return s;
      const order = [...s.order];
      order[s.index] = BACKUPS[s.backupsUsed].id;
      return begin({ ...s, order, backupsUsed: s.backupsUsed + 1 }, s.index, a.now);
    }
    case 'restart':
      return initialState();
  }
}

/* ---------------- lưu tiến độ để lỡ tải lại trang vẫn chơi tiếp ---------------- */

const STORE = 'mln131-show';

export function loadState(now: number): ShowState {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return initialState();
    const s = JSON.parse(raw) as ShowState;
    if (!Array.isArray(s.order) || !s.order.every((id) => BY_ID.has(id)) || s.order.length !== MAIN.length) return initialState();
    // Đang đếm giờ mà tải lại: tạm dừng ở thời gian còn lại, người dẫn bấm tiếp tục.
    if (s.phase === 'question' && s.remainingMs === null) return { ...s, remainingMs: Math.max(1000, (s.endsAt ?? now) - now), endsAt: null };
    return s;
  } catch {
    return initialState();
  }
}

export function saveState(s: ShowState) {
  try {
    localStorage.setItem(STORE, JSON.stringify(s));
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}
