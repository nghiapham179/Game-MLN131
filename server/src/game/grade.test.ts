import { describe, expect, it } from 'vitest';
import bank from '../../data/questions.json';
import { FILL_WEIGHT, SORT_UNITS, fillMatches, gradeQuestion, normalizeText, unitDamage, type FillQuestion, type QuestionDef, type SortQuestion } from './grade';

const sort: SortQuestion = {
  id: 's',
  round: 1,
  kind: 'sort',
  prompt: '',
  buckets: ['A', 'B'],
  items: [
    { text: '1', bucket: 0 },
    { text: '2', bucket: 1 },
    { text: '3', bucket: 0 },
    { text: '4', bucket: 1 },
  ],
  explain: '',
};
const fill: FillQuestion = { id: 'f', round: 3, kind: 'fill', prompt: '___', answers: ['đa dạng'], explain: '' };

describe('chấm câu xếp thẻ', () => {
  it('thẻ đúng là ý đúng, thẻ sai là ý sai, thẻ chưa xếp không tính', () => {
    const { graded, correct } = gradeQuestion(sort, { 'binh-dang': { placements: [0, 0, null, 1], target: 'tu-quyet', submittedAt: 0 } }, { hit: 5, wrong: 3 });
    expect(correct).toEqual([0, 1, 2, 3]);
    expect(graded['binh-dang']).toEqual({ choices: [0, 5, 3], target: 'tu-quyet' });
  });

  it('xếp đúng hết luôn bằng SORT_UNITS đòn, dù câu có bao nhiêu thẻ', () => {
    const r = unitDamage({ ...sort, items: [...sort.items, ...sort.items] }, { hit: 5, wrong: 3 });
    expect(r.hit * 8).toBeCloseTo(5 * SORT_UNITS);
    expect(r.wrong * 8).toBeCloseTo(3 * SORT_UNITS);
  });
});

describe('chấm câu điền từ', () => {
  it('bỏ dấu, chữ hoa, ký tự thừa', () => {
    expect(normalizeText('  Đa   DẠNG! ')).toBe('da dang');
  });

  it('chấp nhận gõ không dấu và sai 1 ký tự', () => {
    expect(fillMatches(fill, 'da dang')).toBe(true);
    expect(fillMatches(fill, 'Đa dạngg')).toBe(true);
    expect(fillMatches(fill, 'thống nhất')).toBe(false);
    expect(fillMatches(fill, '')).toBe(false);
  });

  it('đúng = mọi ý đúng, sai = 1 ý sai, bỏ trống = không tính', () => {
    const { graded, correct } = gradeQuestion(
      fill,
      {
        'binh-dang': { text: 'đa dạng', target: null, submittedAt: 0 },
        'tu-quyet': { text: 'phong phú', target: null, submittedAt: 0 },
        'tach-ra': { text: '  ', target: null, submittedAt: 0 },
      },
      { hit: 7, wrong: 4 },
    );
    expect(correct).toHaveLength(FILL_WEIGHT);
    expect(graded['binh-dang']!.choices).toEqual(correct);
    expect(graded['tu-quyet']!.choices).toEqual([FILL_WEIGHT]);
    expect(graded['tach-ra']!.choices).toEqual([]);
  });
});

describe('bộ câu hỏi', () => {
  const all = [...bank.questions, ...bank.backups] as unknown as QuestionDef[];
  it('8 câu chính, vòng nào cũng có câu, câu cuối là điền từ', () => {
    expect(bank.questions).toHaveLength(8);
    for (const r of [1, 2, 3]) expect(bank.questions.filter((q) => q.round === r).length).toBeGreaterThanOrEqual(2);
    expect(bank.questions.at(-1)!.kind).toBe('fill');
  });
  it('mỗi câu xếp thẻ hợp lệ: nhóm nào cũng có thẻ, id không trùng', () => {
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    for (const q of all) {
      expect(q.explain.length).toBeGreaterThan(20);
      if (q.kind === 'sort') {
        expect(q.items.length).toBeGreaterThanOrEqual(4);
        q.buckets.forEach((_, b) => expect(q.items.some((it) => it.bucket === b), `${q.id} nhóm ${b}`).toBe(true));
        for (const it of q.items) expect(it.bucket).toBeLessThan(q.buckets.length);
      } else {
        expect(q.prompt).toContain('___');
        expect(q.answers.length).toBeGreaterThan(0);
      }
    }
  });
});
