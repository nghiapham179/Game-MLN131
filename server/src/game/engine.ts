import { CLASS_BY_ID, CLASS_IDS } from '../../../shared/classes';
import { GAME_CONFIG, type GameConfig } from '../../../shared/config';
import type {
  GradedAnswer,
  ClassId,
  RankRow,
  RevealEvent,
  RevealResult,
  TeamResult,
  TeamState,
} from '../../../shared/types';

export function createTeam(classId: ClassId): TeamState {
  const hp = CLASS_BY_ID[classId].hp;
  return {
    classId,
    hp,
    maxHp: hp,
    alive: true,
    eliminatedAt: null,
    tachRa: 'ready',
    stats: { dealt: 0, taken: 0, perfect: 0 },
  };
}

const order = (id: ClassId) => CLASS_IDS.indexOf(id);

/** Đội còn sống nhiều máu nhất (trừ chính mình); nhiều đội hoà máu thì chọn ngẫu nhiên. */
export function pickAutoTarget(teams: TeamState[], self: ClassId, rng: () => number = Math.random): ClassId | null {
  const foes = teams.filter((t) => t.alive && t.classId !== self);
  if (foes.length === 0) return null;
  const top = Math.max(...foes.map((t) => t.hp));
  const leaders = foes.filter((t) => t.hp === top);
  return leaders[Math.floor(rng() * leaders.length)].classId;
}

/** Gọi khi bắt đầu một câu hỏi: khiên Tách Ra đã nạp sẽ có hiệu lực cho câu này. */
export function onQuestionStart(teams: TeamState[]): TeamState[] {
  return teams.map((t) => (t.tachRa === 'armed' ? { ...t, tachRa: 'active' } : t));
}

interface PendingHit {
  from: ClassId;
  to: ClassId;
  raw: number;
  autoTarget: boolean;
  bonus: 'binh-dang' | 'tu-quyet' | null;
}

/**
 * Tính kết quả một câu hỏi. Mọi đòn tính đồng thời dựa trên máu trước khi công bố.
 * Thứ tự: đòn đánh → giảm trừ (Tách Ra, Liên Hiệp) → phản đòn (Ý Thức) → tự mất máu → hồi máu → xét loại.
 */
export function resolveQuestion(
  teams: TeamState[],
  answers: Partial<Record<ClassId, GradedAnswer>>,
  correct: number[],
  round: { hit: number; wrong: number },
  questionNumber: number,
  cfg: GameConfig = GAME_CONFIG,
  rng: () => number = Math.random,
): { teams: TeamState[]; result: Omit<RevealResult, 'explain'>; rawHp: Partial<Record<ClassId, number>> } {
  const p = cfg.passives;
  const correctSet = new Set(correct);
  const before = new Map(teams.map((t) => [t.classId, t]));
  const alive = teams.filter((t) => t.alive);

  const results: Partial<Record<ClassId, TeamResult>> = {};
  const pending: PendingHit[] = [];

  for (const t of alive) {
    const a = answers[t.classId];
    if (!a) {
      results[t.classId] = {
        answered: false,
        choices: [],
        target: null,
        autoTarget: false,
        correctCount: 0,
        wrongCount: 0,
        perfect: false,
      };
      continue;
    }
    const choices = [...new Set(a.choices)];
    const correctCount = choices.filter((c) => correctSet.has(c)).length;
    const wrongCount = choices.length - correctCount;
    const perfect = correctCount === correct.length && wrongCount === 0;

    let target = a.target;
    let autoTarget = false;
    if (!target || target === t.classId || !before.get(target)?.alive) {
      target = pickAutoTarget(teams, t.classId, rng);
      autoTarget = true;
    }
    results[t.classId] = { answered: true, choices, target, autoTarget, correctCount, wrongCount, perfect };

    if (correctCount > 0 && target) {
      let raw = correctCount * round.hit * CLASS_BY_ID[t.classId].dmgMult;
      let bonus: PendingHit['bonus'] = null;
      if (t.classId === 'binh-dang' && before.get(target)!.hp > t.hp) {
        raw *= 1 + p.binhDangBonus;
        bonus = 'binh-dang';
      }
      if (t.classId === 'tu-quyet' && perfect) {
        raw *= p.tuQuyetPerfectMult;
        bonus = 'tu-quyet';
      }
      pending.push({ from: t.classId, to: target, raw, autoTarget, bonus });
    }
  }

  const attackers = new Map<ClassId, number>();
  for (const h of pending) attackers.set(h.to, (attackers.get(h.to) ?? 0) + 1);

  const damage = new Map<ClassId, number>();
  const dealt = new Map<ClassId, number>();
  const add = (m: Map<ClassId, number>, k: ClassId, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const isImmune = (id: ClassId) => id === 'tach-ra' && before.get(id)!.tachRa === 'active';

  const hitEvents: RevealEvent[] = [];
  const reflectEvents: RevealEvent[] = [];

  for (const h of pending) {
    let amount = h.raw;
    let mitigated: 'tach-ra' | 'lien-hiep' | null = null;
    if (isImmune(h.to)) {
      amount = 0;
      mitigated = 'tach-ra';
    } else if (h.to === 'lien-hiep' && (attackers.get(h.to) ?? 0) >= p.lienHiepMinAttackers) {
      amount *= 1 - p.lienHiepReduction;
      mitigated = 'lien-hiep';
    }
    amount = Math.round(amount);
    add(damage, h.to, amount);
    add(dealt, h.from, amount);
    hitEvents.push({
      type: 'hit',
      from: h.from,
      to: h.to,
      amount,
      raw: Math.round(h.raw),
      autoTarget: h.autoTarget,
      bonus: h.bonus,
      mitigated,
    });

    if (h.to === 'y-thuc' && amount > 0 && !isImmune(h.from)) {
      const r = Math.round(amount * p.yThucReflect);
      if (r > 0) {
        add(damage, h.from, r);
        add(dealt, 'y-thuc', r);
        reflectEvents.push({ type: 'reflect', from: 'y-thuc', to: h.from, amount: r });
      }
    }
  }

  const selfEvents: RevealEvent[] = [];
  const healEvents: RevealEvent[] = [];
  const heal = new Map<ClassId, number>();
  for (const t of alive) {
    const r = results[t.classId]!;
    // Sát thương khi sai có thể đặt bằng 0 (không trừ máu): khi đó không phát sự kiện.
    const selfAmount = Math.round(r.wrongCount * round.wrong);
    if (selfAmount > 0) {
      add(damage, t.classId, selfAmount);
      selfEvents.push({ type: 'self', team: t.classId, amount: selfAmount, wrong: r.wrongCount });
    }
    if (r.perfect) {
      const amount =
        t.classId === 'tu-quyet' ? 0 : t.classId === 'lien-hiep-cong-nhan' ? p.lienHiepCongNhanHeal : cfg.perfectHeal;
      if (amount > 0) heal.set(t.classId, amount);
    }
  }

  const hpBefore: Partial<Record<ClassId, number>> = {};
  const hpAfter: Partial<Record<ClassId, number>> = {};
  const rawHp: Partial<Record<ClassId, number>> = {};
  const tailEvents: RevealEvent[] = [];
  const eliminated: RevealEvent[] = [];

  const next = teams.map((t) => {
    if (!t.alive) return t;
    hpBefore[t.classId] = t.hp;
    const dmg = damage.get(t.classId) ?? 0;
    const afterDamage = t.hp - dmg;
    const healAmount = heal.get(t.classId) ?? 0;
    const hp = Math.min(t.maxHp, afterDamage + healAmount);
    const effectiveHeal = Math.max(0, hp - afterDamage);
    rawHp[t.classId] = hp;
    if (effectiveHeal > 0) healEvents.push({ type: 'heal', team: t.classId, amount: effectiveHeal });

    const nt: TeamState = {
      ...t,
      hp: Math.max(0, hp),
      stats: {
        dealt: t.stats.dealt + (dealt.get(t.classId) ?? 0),
        taken: t.stats.taken + dmg,
        perfect: t.stats.perfect + (results[t.classId]?.perfect ? 1 : 0),
      },
    };
    if (nt.tachRa === 'active') nt.tachRa = 'spent';
    if (hp <= 0) {
      nt.alive = false;
      nt.eliminatedAt = questionNumber;
      eliminated.push({ type: 'eliminated', team: t.classId });
    } else if (nt.classId === 'tach-ra' && nt.tachRa === 'ready' && hp <= p.tachRaThreshold) {
      nt.tachRa = 'armed';
      tailEvents.push({ type: 'tach-ra-armed', team: t.classId });
    }
    hpAfter[t.classId] = nt.hp;
    return nt;
  });

  // Đội bị loại vẫn nhận phần sát thương đã gây ra trong câu này.
  return {
    teams: next,
    rawHp,
    result: {
      correct: [...correct].sort((a, b) => a - b),
      results,
      events: [...hitEvents, ...reflectEvents, ...selfEvents, ...healEvents, ...tailEvents, ...eliminated],
      hpBefore,
      hpAfter,
    },
  };
}

export type EndCheck =
  | { status: 'continue' }
  | { status: 'winner'; winner: ClassId }
  | { status: 'tiebreak'; contenders: ClassId[] };

/**
 * @param eliminatedNow đội vừa bị loại ở câu này
 * @param isLast đây là câu cuối cùng
 * @param rawHp máu chưa chặn dưới 0 ở câu này: nếu mọi đội cùng bị loại, đội bị đánh lố ít nhất thắng
 */
export function checkEnd(
  teams: TeamState[],
  eliminatedNow: ClassId[],
  isLast: boolean,
  rawHp: Partial<Record<ClassId, number>> = {},
): EndCheck {
  const alive = teams.filter((t) => t.alive);
  if (alive.length === 1) return { status: 'winner', winner: alive[0].classId };
  if (alive.length === 0) {
    if (eliminatedNow.length === 1) return { status: 'winner', winner: eliminatedNow[0] };
    const best = Math.max(...eliminatedNow.map((id) => rawHp[id] ?? 0));
    const leaders = eliminatedNow.filter((id) => (rawHp[id] ?? 0) === best);
    if (leaders.length === 1) return { status: 'winner', winner: leaders[0] };
    return { status: 'tiebreak', contenders: sortIds(leaders) };
  }
  if (!isLast) return { status: 'continue' };
  const top = Math.max(...alive.map((t) => t.hp));
  const leaders = alive.filter((t) => t.hp === top).map((t) => t.classId);
  if (leaders.length === 1) return { status: 'winner', winner: leaders[0] };
  return { status: 'tiebreak', contenders: sortIds(leaders) };
}

const sortIds = (ids: ClassId[]) => [...ids].sort((a, b) => order(a) - order(b));

/** Gần đáp án nhất thắng; bằng nhau thì ai nộp sớm hơn thắng; không nộp coi như xa nhất. */
export function resolveTiebreak(
  contenders: ClassId[],
  guesses: Partial<Record<ClassId, { value: number; submittedAt: number }>>,
  answer: number,
): ClassId {
  const scored = contenders.map((id) => {
    const g = guesses[id];
    return {
      id,
      dist: g ? Math.abs(g.value - answer) : Number.POSITIVE_INFINITY,
      at: g ? g.submittedAt : Number.POSITIVE_INFINITY,
    };
  });
  scored.sort((a, b) => a.dist - b.dist || a.at - b.at || order(a.id) - order(b.id));
  return scored[0].id;
}

/** Bảng xếp hạng: đội thắng → đội còn sống theo máu → đội bị loại muộn hơn xếp trên. */
export function rank(teams: TeamState[], winner: ClassId | null): RankRow[] {
  const sorted = [...teams].sort((a, b) => {
    if (winner) {
      if (a.classId === winner) return -1;
      if (b.classId === winner) return 1;
    }
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.alive) return b.hp - a.hp || b.stats.dealt - a.stats.dealt;
    return (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0) || b.stats.dealt - a.stats.dealt;
  });
  return sorted.map((t, i) => ({
    classId: t.classId,
    place: i + 1,
    hp: t.hp,
    eliminatedAt: t.eliminatedAt,
    dealt: t.stats.dealt,
  }));
}
