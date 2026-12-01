import { describe, expect, it } from 'vitest';
import type { Answer, ClassId, RevealEvent, TeamState } from '../../../shared/types';
import { checkEnd, createTeam, onQuestionStart, pickAutoTarget, rank, resolveQuestion, resolveTiebreak } from './engine';

const R = { hit: 10, wrong: 4 };
const CORRECT = [0, 1, 2]; // 5 đáp án 0..4, đúng 0,1,2

function teams(...ids: ClassId[]): TeamState[] {
  return ids.map(createTeam);
}
function setHp(ts: TeamState[], id: ClassId, hp: number) {
  ts.find((t) => t.classId === id)!.hp = hp;
}
function ans(choices: number[], target: ClassId | null = null): Answer {
  return { choices, target, submittedAt: 0 };
}
const hp = (ts: TeamState[], id: ClassId) => ts.find((t) => t.classId === id)!.hp;
const evs = (events: RevealEvent[], type: RevealEvent['type']) => events.filter((e) => e.type === type);

describe('đúng / sai / hoàn hảo', () => {
  it('mỗi đáp án đúng gây sát thương × hệ số class; mỗi đáp án sai tự trừ máu', () => {
    const ts = teams('binh-dang', 'lien-hiep-cong-nhan');
    // Bình Đẳng chọn 2 đúng + 1 sai, đánh LHCN (máu bằng nhau → không cộng)
    const { teams: out, result } = resolveQuestion(ts, { 'binh-dang': ans([0, 1, 4], 'lien-hiep-cong-nhan') }, CORRECT, R, 1);
    expect(hp(out, 'lien-hiep-cong-nhan')).toBe(100 - 20);
    expect(hp(out, 'binh-dang')).toBe(100 - 4);
    expect(result.results['binh-dang']).toMatchObject({ correctCount: 2, wrongCount: 1, perfect: false });
    expect(result.results['lien-hiep-cong-nhan']?.answered).toBe(false);
  });

  it('hoàn hảo hồi +5, không vượt máu tối đa', () => {
    const ts = teams('binh-dang', 'lien-hiep');
    setHp(ts, 'binh-dang', 98);
    const { teams: out, result } = resolveQuestion(ts, { 'binh-dang': ans([0, 1, 2], 'lien-hiep') }, CORRECT, R, 1);
    expect(hp(out, 'binh-dang')).toBe(100);
    expect(evs(result.events, 'heal')).toEqual([{ type: 'heal', team: 'binh-dang', amount: 2 }]);
  });

  it('chọn trùng đáp án chỉ tính một lần', () => {
    const ts = teams('binh-dang', 'lien-hiep-cong-nhan');
    const { teams: out } = resolveQuestion(ts, { 'binh-dang': ans([0, 0, 0], 'lien-hiep-cong-nhan') }, CORRECT, R, 1);
    expect(hp(out, 'lien-hiep-cong-nhan')).toBe(90);
  });
});

describe('chọn mục tiêu', () => {
  it('không chọn mục tiêu → tự đánh đội nhiều máu nhất', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'lien-hiep');
    const { result } = resolveQuestion(ts, { 'binh-dang': ans([0]) }, CORRECT, R, 1);
    expect(result.results['binh-dang']).toMatchObject({ target: 'lien-hiep', autoTarget: true });
  });

  it('chọn chính mình hoặc đội đã bị loại → tự chọn lại', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'lien-hiep-cong-nhan');
    ts[1].alive = false;
    ts[1].hp = 0;
    const r1 = resolveQuestion(ts, { 'binh-dang': ans([0], 'binh-dang') }, CORRECT, R, 1).result;
    const r2 = resolveQuestion(ts, { 'binh-dang': ans([0], 'tu-quyet') }, CORRECT, R, 1).result;
    expect(r1.results['binh-dang']?.target).toBe('lien-hiep-cong-nhan');
    expect(r2.results['binh-dang']?.target).toBe('lien-hiep-cong-nhan');
  });

  it('nhiều đội hoà máu thì chọn ngẫu nhiên trong số đó', () => {
    const ts = teams('lien-hiep-cong-nhan', 'binh-dang', 'tach-ra', 'tu-quyet');
    setHp(ts, 'lien-hiep-cong-nhan', 80);
    setHp(ts, 'binh-dang', 80);
    setHp(ts, 'tu-quyet', 20);
    expect(pickAutoTarget(ts, 'tach-ra', () => 0)).toBe('lien-hiep-cong-nhan');
    expect(pickAutoTarget(ts, 'tach-ra', () => 0.99)).toBe('binh-dang');
  });

  it('đội không trả lời được đúng nào thì không tạo đòn đánh', () => {
    const ts = teams('binh-dang', 'tu-quyet');
    const { result } = resolveQuestion(ts, { 'binh-dang': ans([3, 4], 'tu-quyet') }, CORRECT, R, 1);
    expect(evs(result.events, 'hit')).toHaveLength(0);
  });
});

describe('nội tại class', () => {
  it('Bình Đẳng +30% khi mục tiêu nhiều máu hơn, không cộng khi ít máu hơn', () => {
    const ts = teams('binh-dang', 'lien-hiep', 'tu-quyet');
    setHp(ts, 'tu-quyet', 50);
    const strong = resolveQuestion(ts, { 'binh-dang': ans([0], 'lien-hiep') }, CORRECT, R, 1).result;
    expect(strong.events[0]).toMatchObject({ type: 'hit', amount: 13, bonus: 'binh-dang' });
    const weak = resolveQuestion(ts, { 'binh-dang': ans([0], 'tu-quyet') }, CORRECT, R, 1).result;
    expect(weak.events[0]).toMatchObject({ type: 'hit', amount: 10, bonus: null });
  });

  it('Tự Quyết ×1.25, hoàn hảo ×1.5 nhưng không hồi máu', () => {
    const ts = teams('tu-quyet', 'binh-dang');
    setHp(ts, 'tu-quyet', 50);
    const { teams: out, result } = resolveQuestion(ts, { 'tu-quyet': ans([0, 1, 2], 'binh-dang') }, CORRECT, R, 1);
    // 3 × 10 × 1.25 × 1.5 = 56.25 → 56
    expect(result.events[0]).toMatchObject({ type: 'hit', amount: 56, bonus: 'tu-quyet' });
    expect(hp(out, 'tu-quyet')).toBe(50);
    expect(evs(result.events, 'heal')).toHaveLength(0);
  });

  it('Liên Hiệp Công Nhân hoàn hảo hồi +10', () => {
    const ts = teams('lien-hiep-cong-nhan', 'binh-dang');
    setHp(ts, 'lien-hiep-cong-nhan', 60);
    const { teams: out } = resolveQuestion(ts, { 'lien-hiep-cong-nhan': ans([0, 1, 2], 'binh-dang') }, CORRECT, R, 1);
    expect(hp(out, 'lien-hiep-cong-nhan')).toBe(70);
  });

  it('Xu Hướng Liên Hiệp chỉ giảm 30% khi bị từ 2 đội trở lên cùng đánh', () => {
    const one = resolveQuestion(teams('lien-hiep', 'binh-dang', 'tu-quyet'), { 'tu-quyet': ans([0], 'lien-hiep') }, CORRECT, R, 1);
    expect(one.result.events[0]).toMatchObject({ amount: 13, mitigated: null }); // 12.5 → 13

    const two = resolveQuestion(
      teams('lien-hiep', 'binh-dang', 'tu-quyet'),
      { 'tu-quyet': ans([0], 'lien-hiep'), 'binh-dang': ans([0], 'lien-hiep') },
      CORRECT,
      R,
      1,
    );
    const hits = evs(two.result.events, 'hit');
    expect(hits.every((h) => h.type === 'hit' && h.mitigated === 'lien-hiep')).toBe(true);
    // Bình Đẳng: 10 × 1.3 = 13 → ×0.7 = 9.1 → 9 ; Tự Quyết: 12.5 × 0.7 = 8.75 → 9
    expect(hp(two.teams, 'lien-hiep')).toBe(130 - 18);
  });

  it('Ý Thức phản 30% sát thương thực nhận; đòn phản không bị phản lại', () => {
    const ts = teams('y-thuc', 'binh-dang');
    setHp(ts, 'binh-dang', 110);
    const { teams: out, result } = resolveQuestion(
      ts,
      { 'binh-dang': ans([0, 1], 'y-thuc'), 'y-thuc': ans([0], 'binh-dang') },
      CORRECT,
      R,
      1,
    );
    // Bình Đẳng đánh 20 (máu bằng nhau, không cộng) → phản 6
    expect(evs(result.events, 'reflect')).toEqual([{ type: 'reflect', from: 'y-thuc', to: 'binh-dang', amount: 6 }]);
    // Ý Thức đánh 9 vào Bình Đẳng, Bình Đẳng không có phản
    expect(hp(out, 'binh-dang')).toBe(110 - 9 - 6);
    expect(hp(out, 'y-thuc')).toBe(110 - 20);
    expect(out.find((t) => t.classId === 'y-thuc')!.stats.dealt).toBe(15);
  });

  it('Tách Ra: lần đầu ≤ 30 máu nạp khiên, câu kế tiếp miễn đòn, sau đó hết', () => {
    let ts = teams('tach-ra', 'binh-dang');
    setHp(ts, 'tach-ra', 45);
    // Câu 1: bị đánh 20 → 25 máu → nạp khiên
    let r = resolveQuestion(ts, { 'binh-dang': ans([0, 1], 'tach-ra') }, CORRECT, R, 1);
    ts = r.teams;
    expect(hp(ts, 'tach-ra')).toBe(25);
    expect(ts[0].tachRa).toBe('armed');
    expect(evs(r.result.events, 'tach-ra-armed')).toHaveLength(1);

    // Câu 2: khiên có hiệu lực → miễn đòn, nhưng vẫn tự mất máu khi chọn sai
    ts = onQuestionStart(ts);
    expect(ts[0].tachRa).toBe('active');
    r = resolveQuestion(ts, { 'binh-dang': ans([0, 1, 2], 'tach-ra'), 'tach-ra': ans([4], 'binh-dang') }, CORRECT, R, 2);
    ts = r.teams;
    expect(r.result.events[0]).toMatchObject({ type: 'hit', to: 'tach-ra', amount: 0, mitigated: 'tach-ra' });
    expect(hp(ts, 'tach-ra')).toBe(25 - 4);
    expect(ts[0].tachRa).toBe('spent');

    // Câu 3: hết khiên, không nạp lại
    ts = onQuestionStart(ts);
    r = resolveQuestion(ts, { 'binh-dang': ans([0], 'tach-ra') }, CORRECT, R, 3);
    expect(hp(r.teams, 'tach-ra')).toBe(11);
    expect(r.teams[0].tachRa).toBe('spent');
  });

  it('Tách Ra đang miễn đòn thì không bị Ý Thức phản', () => {
    let ts = teams('tach-ra', 'y-thuc');
    ts[0].tachRa = 'active';
    const r = resolveQuestion(ts, { 'tach-ra': ans([0], 'y-thuc') }, CORRECT, R, 1);
    expect(evs(r.result.events, 'reflect')).toHaveLength(0);
    ts = r.teams;
    expect(hp(ts, 'tach-ra')).toBe(ts[0].maxHp);
  });

  it('Tách Ra bị loại ngay thì không nạp khiên', () => {
    const ts = teams('tach-ra', 'tu-quyet');
    setHp(ts, 'tach-ra', 10);
    const r = resolveQuestion(ts, { 'tu-quyet': ans([0, 1], 'tach-ra') }, CORRECT, R, 1);
    expect(r.teams[0].alive).toBe(false);
    expect(evs(r.result.events, 'tach-ra-armed')).toHaveLength(0);
  });
});

describe('loại và kết thúc', () => {
  it('máu ≤ 0 bị loại, máu không âm, ghi câu bị loại; đòn của đội bị loại vẫn tính', () => {
    const ts = teams('binh-dang', 'tu-quyet');
    setHp(ts, 'binh-dang', 10);
    setHp(ts, 'tu-quyet', 10);
    const { teams: out, result } = resolveQuestion(
      ts,
      { 'binh-dang': ans([0, 1], 'tu-quyet'), 'tu-quyet': ans([0, 1], 'binh-dang') },
      CORRECT,
      R,
      4,
    );
    expect(out.every((t) => !t.alive && t.hp === 0 && t.eliminatedAt === 4)).toBe(true);
    expect(evs(result.events, 'eliminated')).toHaveLength(2);
    expect(checkEnd(out, ['binh-dang', 'tu-quyet'], false)).toEqual({
      status: 'tiebreak',
      contenders: ['binh-dang', 'tu-quyet'],
    });
  });

  it('đội đã bị loại không trả lời được và không bị đánh', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'y-thuc');
    ts[1].alive = false;
    ts[1].hp = 0;
    const { result } = resolveQuestion(ts, { 'tu-quyet': ans([0, 1, 2], 'binh-dang') }, CORRECT, R, 2);
    expect(result.events).toHaveLength(0);
    expect(result.results['tu-quyet']).toBeUndefined();
  });

  it('còn 1 đội → thắng; chưa hết câu → tiếp tục', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'y-thuc');
    expect(checkEnd(ts, [], false)).toEqual({ status: 'continue' });
    ts[1].alive = false;
    ts[2].alive = false;
    expect(checkEnd(ts, ['y-thuc'], false)).toEqual({ status: 'winner', winner: 'binh-dang' });
  });

  it('hết câu cuối: nhiều máu nhất thắng, hoà máu → phân định', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'y-thuc');
    setHp(ts, 'binh-dang', 40);
    setHp(ts, 'tu-quyet', 40);
    setHp(ts, 'y-thuc', 20);
    expect(checkEnd(ts, [], true)).toEqual({ status: 'tiebreak', contenders: ['binh-dang', 'tu-quyet'] });
    setHp(ts, 'tu-quyet', 39);
    expect(checkEnd(ts, [], true)).toEqual({ status: 'winner', winner: 'binh-dang' });
  });

  it('câu phân định: gần nhất thắng, bằng nhau ai nộp trước thắng, không nộp xếp cuối', () => {
    expect(
      resolveTiebreak(['binh-dang', 'tu-quyet'], { 'binh-dang': { value: 80, submittedAt: 1 }, 'tu-quyet': { value: 86, submittedAt: 2 } }, 85.3),
    ).toBe('tu-quyet');
    expect(
      resolveTiebreak(['binh-dang', 'tu-quyet'], { 'binh-dang': { value: 85, submittedAt: 5 }, 'tu-quyet': { value: 85.6, submittedAt: 2 } }, 85.3),
    ).toBe('tu-quyet');
    expect(resolveTiebreak(['binh-dang', 'tu-quyet'], { 'tu-quyet': { value: 10, submittedAt: 2 } }, 85.3)).toBe('tu-quyet');
  });

  it('xếp hạng: đội thắng, đội còn sống theo máu, đội bị loại muộn xếp trên', () => {
    const ts = teams('binh-dang', 'tu-quyet', 'y-thuc', 'lien-hiep');
    setHp(ts, 'binh-dang', 30);
    setHp(ts, 'y-thuc', 50);
    Object.assign(ts[1], { alive: false, hp: 0, eliminatedAt: 3 });
    Object.assign(ts[3], { alive: false, hp: 0, eliminatedAt: 7 });
    expect(rank(ts, 'binh-dang').map((r) => r.classId)).toEqual(['binh-dang', 'y-thuc', 'lien-hiep', 'tu-quyet']);
  });
});

describe('mọi đội cùng bị loại', () => {
  it('đội bị đánh lố ít hơn thắng; lố bằng nhau mới phân định', () => {
    const ts = teams('binh-dang', 'tu-quyet');
    Object.assign(ts[0], { alive: false, hp: 0 });
    Object.assign(ts[1], { alive: false, hp: 0 });
    expect(checkEnd(ts, ['binh-dang', 'tu-quyet'], false, { 'binh-dang': -3, 'tu-quyet': -10 })).toEqual({
      status: 'winner',
      winner: 'binh-dang',
    });
    expect(checkEnd(ts, ['binh-dang', 'tu-quyet'], false, { 'binh-dang': -4, 'tu-quyet': -4 })).toEqual({
      status: 'tiebreak',
      contenders: ['binh-dang', 'tu-quyet'],
    });
  });

  it('resolveQuestion trả về máu chưa chặn dưới 0', () => {
    const ts = teams('binh-dang', 'tu-quyet');
    setHp(ts, 'tu-quyet', 5);
    const r = resolveQuestion(ts, { 'binh-dang': ans([0, 1], 'tu-quyet') }, CORRECT, R, 1);
    expect(r.rawHp['tu-quyet']).toBe(-15);
    expect(hp(r.teams, 'tu-quyet')).toBe(0);
  });
});
