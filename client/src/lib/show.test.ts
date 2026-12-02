import { describe, expect, it } from 'vitest';
import { BACKUPS, MAIN, SHOW, buildSlots, currentQuestion, initialState, pickHints, reduce, remaining, type Action, type ShowState } from './show';

const T0 = 1_000_000;
const run = (s: ShowState, ...actions: Action[]) => actions.reduce(reduce, s);
const sec = (n: number) => T0 + n * 1000;
const started = () => reduce(initialState(), { type: 'start', now: T0 });
const letters = (s: ShowState) => buildSlots(currentQuestion(s).answer, s.hints, s.opened).flat().filter(Boolean).length;

describe('bộ câu hỏi', () => {
  it('1–8 câu chính, id không trùng, tên ảnh không lộ đáp án', () => {
    expect(MAIN.length).toBeGreaterThanOrEqual(1);
    expect(MAIN.length).toBeLessThanOrEqual(8);
    const all = [...MAIN, ...BACKUPS];
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const q of all) {
      expect(q.images.length).toBeGreaterThan(0);
      expect(q.images.length).toBeLessThanOrEqual(4);
      expect(plain(q.answer).length).toBeGreaterThanOrEqual(3);
      expect(q.explain.length).toBeGreaterThan(20);
      for (const f of q.images) expect(plain(f)).not.toContain(plain(q.answer));
    }
  });
});

describe('ô chữ và gợi ý', () => {
  it('dựng ô theo từ, mở dần, in hoa giữ dấu', () => {
    expect(buildSlots('Bình đẳng', [0, 8], 0)).toEqual([[null, null, null, null], [null, null, null, null]]);
    expect(buildSlots('Bình đẳng', [0, 8], 1)).toEqual([['B', null, null, null], [null, null, null, null]]);
    expect(buildSlots('Bình đẳng', [0, 8], 2)).toEqual([['B', null, null, null], [null, null, null, 'G']]);
    expect(buildSlots('Bình đẳng', [0, 8], 'all')).toEqual([['B', 'Ì', 'N', 'H'], ['Đ', 'Ẳ', 'N', 'G']]);
  });
  it('thứ tự mở chữ: chỉ chữ cái, không trùng, luôn chừa ít nhất 2 chữ', () => {
    for (let i = 0; i < 50; i++) {
      const h = pickHints('Bình đẳng');
      expect(h).toHaveLength(8 - SHOW.keepHidden);
      expect(new Set(h).size).toBe(h.length);
      expect(h).not.toContain(4);
    }
    expect(pickHints('Ab')).toHaveLength(0);
  });
});

describe('diễn biến một câu', () => {
  it('bắt đầu: câu 1, 60 giây, chưa mở chữ', () => {
    const s = started();
    expect(s.phase).toBe('question');
    expect(s.index).toBe(0);
    expect(remaining(s, T0)).toBe(SHOW.answerSeconds * 1000);
    expect(letters(s)).toBe(0);
  });

  it('tự mở chữ khi còn 30 giây và 15 giây; hết giờ thì tự lật đáp án', () => {
    let s = started();
    s = reduce(s, { type: 'tick', now: sec(29) });
    expect(s.opened).toBe(0);
    s = reduce(s, { type: 'tick', now: sec(30) });
    expect(s.opened).toBe(1);
    s = reduce(s, { type: 'tick', now: sec(45) });
    expect(s.opened).toBe(2);
    expect(letters(s)).toBe(2);
    s = reduce(s, { type: 'tick', now: sec(60) });
    expect(s.phase).toBe('reveal');
    expect(s.timeUp).toBe(true);
  });

  it('người dẫn mở thêm chữ bất kỳ lúc nào, không mở quá giới hạn; tick không đóng lại', () => {
    let s = started();
    s = run(s, { type: 'hint', now: sec(1) }, { type: 'hint', now: sec(2) }, { type: 'hint', now: sec(3) });
    expect(s.opened).toBe(3);
    s = reduce(s, { type: 'tick', now: sec(31) });
    expect(s.opened).toBe(3);
    for (let i = 0; i < 30; i++) s = reduce(s, { type: 'hint', now: sec(32) });
    expect(s.opened).toBe(s.hints.length);
  });

  it('tạm dừng: giờ đứng yên, không tự mở chữ, không hết giờ; tiếp tục chạy đúng phần còn lại', () => {
    let s = run(started(), { type: 'pause', now: sec(10) });
    expect(remaining(s, sec(200))).toBe(50_000);
    s = reduce(s, { type: 'tick', now: sec(200) });
    expect(s.phase).toBe('question');
    expect(s.opened).toBe(0);
    s = reduce(s, { type: 'pause', now: sec(200) });
    expect(remaining(s, sec(200))).toBe(50_000);
    s = reduce(s, { type: 'tick', now: sec(220) });
    expect(s.opened).toBe(1);
  });

  it('cộng 15 giây, kể cả khi đang tạm dừng', () => {
    let s = run(started(), { type: 'extend', now: sec(10) });
    expect(remaining(s, sec(10))).toBe(65_000);
    s = run(s, { type: 'pause', now: sec(20) }, { type: 'extend', now: sec(20) });
    expect(remaining(s, sec(20))).toBe(70_000);
  });

  it('lật đáp án sớm (có người đoán đúng): không phải hết giờ', () => {
    const s = run(started(), { type: 'reveal', now: sec(12) });
    expect(s.phase).toBe('reveal');
    expect(s.timeUp).toBe(false);
  });
});

describe('chuyển câu', () => {
  it('"tiếp" khi đang đếm giờ thì lật đáp án trước, bấm lần nữa mới sang câu', () => {
    let s = reduce(started(), { type: 'next', now: sec(5) });
    expect(s.phase).toBe('reveal');
    s = reduce(s, { type: 'next', now: sec(6) });
    expect(s.phase).toBe('question');
    expect(s.index).toBe(1);
    expect(remaining(s, sec(6))).toBe(60_000);
  });

  it('hết 8 câu thì sang màn tổng kết; "chơi lại" về màn đầu', () => {
    let s = started();
    for (let i = 0; i < MAIN.length; i++) s = run(s, { type: 'reveal', now: T0 }, { type: 'next', now: T0 });
    expect(s.phase).toBe('end');
    s = reduce(s, { type: 'prev', now: T0 });
    expect(s.phase).toBe('reveal');
    expect(s.index).toBe(MAIN.length - 1);
    expect(reduce(s, { type: 'restart' }).phase).toBe('cover');
  });

  it('câu trước: chơi lại câu đó từ đầu; ở câu 1 thì không lùi', () => {
    let s = run(started(), { type: 'next', now: T0 }, { type: 'next', now: T0 });
    expect(s.index).toBe(1);
    s = reduce(s, { type: 'prev', now: sec(3) });
    expect(s.index).toBe(0);
    expect(s.phase).toBe('question');
    expect(reduce(s, { type: 'prev', now: sec(4) }).index).toBe(0);
  });

  it('không có câu dự phòng thì nút đổi câu không làm gì', () => {
    const s = run(started(), { type: 'next', now: T0 }, { type: 'next', now: T0 });
    const after = reduce({ ...s, backupsUsed: BACKUPS.length }, { type: 'swapBackup', now: sec(20) });
    expect(after.order).toEqual(s.order);
    expect(after.index).toBe(s.index);
  });

  it.skipIf(BACKUPS.length === 0)('câu dự phòng thay đúng vị trí, đếm lại giờ; hết dự phòng thì không đổi', () => {
    let s = run(started(), { type: 'next', now: T0 }, { type: 'next', now: T0 });
    const before = currentQuestion(s).id;
    s = reduce(s, { type: 'swapBackup', now: sec(20) });
    expect(s.index).toBe(1);
    expect(currentQuestion(s).id).toBe(BACKUPS[0].id);
    expect(currentQuestion(s).id).not.toBe(before);
    expect(remaining(s, sec(20))).toBe(60_000);
    for (let i = 0; i < 10; i++) s = reduce(s, { type: 'swapBackup', now: sec(21) });
    expect(s.backupsUsed).toBe(BACKUPS.length);
    expect(s.order).toHaveLength(MAIN.length);
  });
});
