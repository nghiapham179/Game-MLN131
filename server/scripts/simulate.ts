/**
 * Mô phỏng nhiều ván với 6 bot để chỉnh cân bằng.
 * Chạy: npm run simulate -- [số ván]
 */
import { CLASS_IDS, CLASS_BY_ID } from '../../shared/classes';
import { GAME_CONFIG } from '../../shared/config';
import type { Answer, ClassId, TeamState } from '../../shared/types';
import bankJson from '../data/questions.json';
import { checkEnd, createTeam, onQuestionStart, resolveQuestion } from '../src/game/engine';
import { gradeQuestion, type QuestionDef } from '../src/game/grade';

const bank = bankJson as unknown as { questions: QuestionDef[] };

const GAMES = Number(process.argv[2]) || 2000;
type Strategy = 'weakest' | 'strongest' | 'random' | 'auto';
const STRATEGIES: Strategy[] = ['weakest', 'strongest', 'random', 'auto'];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Khi sai bị trừ máu, bot bỏ trống ~10% số thẻ; khi không bị trừ thì xếp hết. Mỗi thẻ đúng với xác suất acc; câu điền từ đúng với xác suất acc × 0.9. */
function botAnswer(team: TeamState, teams: TeamState[], q: QuestionDef, acc: number, strat: Strategy): Answer {
  const raw: Pick<Answer, 'placements' | 'text'> = {};
  if (q.kind === 'sort') {
    raw.placements = q.items.map((it) => {
      if (GAME_CONFIG.rounds[q.round].wrong > 0 && Math.random() > 0.9) return null;
      if (Math.random() < acc) return it.bucket;
      const others = q.buckets.map((_, b) => b).filter((b) => b !== it.bucket);
      return pick(others);
    });
  } else {
    raw.text = Math.random() < acc * 0.9 ? q.answers[0] : Math.random() < 0.7 ? 'sai' : '';
  }
  const foes = teams.filter((t) => t.alive && t.classId !== team.classId);
  let target: ClassId | null = null;
  const shuffled = [...foes].sort(() => Math.random() - 0.5);
  if (strat === 'weakest') target = shuffled.sort((a, b) => a.hp - b.hp)[0]?.classId ?? null;
  else if (strat === 'strongest') target = shuffled.sort((a, b) => b.hp - a.hp)[0]?.classId ?? null;
  else if (strat === 'random') target = foes.length ? pick(foes).classId : null;
  return { ...raw, target, submittedAt: 0 };
}

const wins: Record<string, number> = Object.fromEntries(CLASS_IDS.map((c) => [c, 0]));
const endAt: Record<string, number> = {};
const survivors: Record<string, number> = {};
let tiebreaks = 0;
let firstElim = 0;
let firstElimCount = 0;

for (let g = 0; g < GAMES; g++) {
  let teams = CLASS_IDS.map(createTeam);
  const acc = Object.fromEntries(CLASS_IDS.map((c) => [c, 0.5 + Math.random() * 0.4]));
  const strat = Object.fromEntries(CLASS_IDS.map((c) => [c, pick(STRATEGIES)]));
  const qs = bank.questions;
  let winner: ClassId | null = null;
  let ended = qs.length;
  let sawElim = false;

  for (let qi = 0; qi < qs.length; qi++) {
    const q = qs[qi];
    teams = onQuestionStart(teams);
    const answers: Partial<Record<ClassId, Answer>> = {};
    for (const t of teams) if (t.alive) answers[t.classId] = botAnswer(t, teams, q, acc[t.classId], strat[t.classId]);
    const { graded, correct, round } = gradeQuestion(q, answers, GAME_CONFIG.rounds[q.round]);
    const r = resolveQuestion(teams, graded, correct, round, qi + 1);
    teams = r.teams;
    const elim = r.result.events.flatMap((e) => (e.type === 'eliminated' ? [e.team] : []));
    if (elim.length && !sawElim) {
      sawElim = true;
      firstElim += qi + 1;
      firstElimCount++;
    }
    const end = checkEnd(teams, elim, qi === qs.length - 1, r.rawHp);
    if (end.status === 'winner') {
      winner = end.winner;
      ended = qi + 1;
      break;
    }
    if (end.status === 'tiebreak') {
      tiebreaks++;
      winner = pick(end.contenders);
      ended = qi + 1;
      break;
    }
  }
  wins[winner!]++;
  endAt[ended] = (endAt[ended] ?? 0) + 1;
  const alive = teams.filter((t) => t.alive).length;
  survivors[alive] = (survivors[alive] ?? 0) + 1;
}

const pct = (n: number) => ((n / GAMES) * 100).toFixed(1).padStart(5) + '%';
console.log(`\nMô phỏng ${GAMES} ván, ${CLASS_IDS.length} đội\n`);
console.log('Tỉ lệ thắng theo class (mục tiêu 12–22%):');
for (const c of CLASS_IDS) {
  const p = wins[c] / GAMES;
  const flag = p < 0.12 || p > 0.22 ? '  ⚠' : '';
  console.log(`  ${CLASS_BY_ID[c].name.padEnd(22)} ${pct(wins[c])}${flag}`);
}
console.log('\nVán kết thúc ở câu:');
for (const k of Object.keys(endAt).map(Number).sort((a, b) => a - b)) console.log(`  câu ${String(k).padStart(2)}: ${pct(endAt[k])}`);
console.log('\nSố đội còn sống lúc kết thúc:');
for (const k of Object.keys(survivors).map(Number).sort((a, b) => a - b)) console.log(`  ${k} đội: ${pct(survivors[k])}`);
console.log(`\nCâu bị loại đầu tiên (trung bình): ${(firstElim / Math.max(1, firstElimCount)).toFixed(1)}`);
console.log(`Ván phải dùng câu phân định: ${pct(tiebreaks)}`);
const N = bank.questions.length;
const late = Object.entries(endAt).filter(([k]) => Number(k) >= N - 1).reduce((a, [, v]) => a + v, 0);
console.log(`Ván đi tới 2 câu cuối (${N - 1}–${N}): ${pct(late)}
`);
