import fs from 'node:fs';
import path from 'node:path';
import { CLASS_IDS } from '../../../shared/classes';
import { GAME_CONFIG } from '../../../shared/config';
import type {
  Ack,
  Answer,
  ClassId,
  ClientView,
  Phase,
  PublicQuestion,
  RankRow,
  RevealResult,
  Role,
  TeamState,
} from '../../../shared/types';
import bankJson from '../../data/questions.json';
import { checkEnd, createTeam, onQuestionStart, rank, resolveQuestion, resolveTiebreak, type EndCheck } from './engine';
import { FILL_WEIGHT, gradeQuestion, prepareQuestion, unitDamage, type QuestionDef } from './grade';

const bank = bankJson as unknown as {
  questions: QuestionDef[];
  backups: QuestionDef[];
  tiebreak: { prompt: string; answer: number; unit: string; explain: string };
};

interface TiebreakState {
  contenders: ClassId[];
  guesses: Partial<Record<ClassId, { value: number; submittedAt: number }>>;
  endsAt: number | null;
  revealed: boolean;
}

interface State {
  phase: Phase;
  roomCode: string;
  claims: Partial<Record<ClassId, string>>;
  joined: string[];
  teams: TeamState[];
  questions: QuestionDef[];
  backupsUsed: number;
  qIndex: number;
  answers: Partial<Record<ClassId, Answer>>;
  endsAt: number | null;
  paused: boolean;
  remainingMs: number | null;
  reveal: RevealResult | null;
  pendingEnd: EndCheck | null;
  tiebreak: TiebreakState | null;
  winner: ClassId | null;
  ranking: RankRow[] | null;
}

export type HostAction =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'reveal' }
  | { type: 'pause' }
  | { type: 'extend'; seconds?: number }
  | { type: 'swapBackup' }
  | { type: 'skip' }
  | { type: 'undo' }
  | { type: 'adjustHp'; classId: ClassId; delta: number }
  | { type: 'resetDevice'; classId: ClassId }
  | { type: 'resetGame' }
  | { type: 'newCode' };

export type PlayerAction =
  | { type: 'join'; code: string }
  | { type: 'pick'; classId: ClassId }
  | { type: 'release' }
  | { type: 'answer'; placements?: (number | null)[]; text?: string; target: ClassId | null }
  | { type: 'tiebreak'; value: number };

const UNDO_LIMIT = 5;
const ok: Ack = { ok: true };
const fail = (error: string): Ack => ({ ok: false, error });

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const prepare = (q: QuestionDef): QuestionDef => prepareQuestion(q, shuffle);
const randomCode = () => String(Math.floor(1000 + Math.random() * 9000));
const clone = <T>(v: T): T => structuredClone(v);

function freshState(roomCode: string, claims: State['claims'] = {}, joined: string[] = []): State {
  return {
    phase: 'lobby',
    roomCode,
    claims,
    joined,
    teams: [],
    questions: [],
    backupsUsed: 0,
    qIndex: -1,
    answers: {},
    endsAt: null,
    paused: false,
    remainingMs: null,
    reveal: null,
    pendingEnd: null,
    tiebreak: null,
    winner: null,
    ranking: null,
  };
}

export class Room {
  private s: State;
  private undo: State[] = [];
  private timer: NodeJS.Timeout | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private connected = new Map<string, number>(); // token → số kết nối

  constructor(
    private readonly onChange: () => void,
    private readonly snapshotFile: string | null = null,
    roomCode = process.env.ROOM_CODE || randomCode(),
  ) {
    this.s = this.load() ?? freshState(roomCode);
    this.rearmTimer();
  }

  // ---------- lưu / khôi phục ----------
  private load(): State | null {
    if (!this.snapshotFile || !fs.existsSync(this.snapshotFile)) return null;
    try {
      const data = JSON.parse(fs.readFileSync(this.snapshotFile, 'utf8'));
      this.undo = data.undo ?? [];
      console.log('[room] khôi phục trạng thái từ snapshot, pha:', data.state.phase);
      return data.state as State;
    } catch (e) {
      console.warn('[room] snapshot hỏng, bỏ qua', e);
      return null;
    }
  }

  private persist() {
    if (!this.snapshotFile) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(this.snapshotFile!), { recursive: true });
        fs.writeFileSync(this.snapshotFile!, JSON.stringify({ state: this.s, undo: this.undo }));
      } catch (e) {
        console.warn('[room] không ghi được snapshot', e);
      }
    }, 150);
  }

  private changed() {
    this.persist();
    this.onChange();
  }

  // ---------- hẹn giờ ----------
  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private rearmTimer() {
    this.clearTimer();
    const { phase, endsAt, paused } = this.s;
    if (paused || !endsAt) return;
    if (phase !== 'question' && phase !== 'tiebreak') return;
    const ms = Math.max(0, endsAt - Date.now());
    this.timer = setTimeout(() => this.onTimeUp(), ms);
  }

  private onTimeUp() {
    if (this.s.phase === 'question') {
      this.s.phase = 'locked';
      this.s.endsAt = null;
      this.changed();
      this.scheduleAutoReveal();
    } else if (this.s.phase === 'tiebreak' && this.s.tiebreak) {
      this.s.tiebreak.endsAt = null;
      this.changed();
      this.scheduleAutoReveal();
    }
  }

  /**
   * Tự công bố sau một nhịp ngắn. Dùng chung `this.timer`, nên mọi thao tác gọi
   * clearTimer/rearmTimer (công bố tay, gia hạn, thay câu, hoàn tác, chơi lại) đều huỷ nó.
   */
  private scheduleAutoReveal() {
    const delay = GAME_CONFIG.autoRevealDelayMs;
    if (!delay) return;
    this.clearTimer();
    const qIndex = this.s.qIndex;
    this.timer = setTimeout(() => {
      this.timer = null;
      const s = this.s;
      if (s.qIndex !== qIndex) return;
      if (s.phase === 'locked') this.revealQuestion();
      else if (s.phase === 'tiebreak' && s.tiebreak && !s.tiebreak.revealed && s.tiebreak.endsAt === null) this.revealTiebreak();
    }, delay);
  }

  // ---------- truy vấn ----------
  get roomCode() {
    return this.s.roomCode;
  }

  get phase() {
    return this.s.phase;
  }

  classOf(token: string): ClassId | null {
    const entry = Object.entries(this.s.claims).find(([, t]) => t === token);
    return (entry?.[0] as ClassId) ?? null;
  }

  connect(token: string) {
    this.connected.set(token, (this.connected.get(token) ?? 0) + 1);
    this.onChange();
  }

  disconnect(token: string) {
    const n = (this.connected.get(token) ?? 1) - 1;
    if (n <= 0) this.connected.delete(token);
    else this.connected.set(token, n);
    this.onChange();
  }

  private currentQuestion(): QuestionDef | null {
    return this.s.questions[this.s.qIndex] ?? null;
  }

  private roundOf(q: QuestionDef) {
    return GAME_CONFIG.rounds[q.round] ?? GAME_CONFIG.rounds[1];
  }

  private aliveIds(): ClassId[] {
    return this.s.teams.filter((t) => t.alive).map((t) => t.classId);
  }

  // ---------- người chơi ----------
  player(token: string, a: PlayerAction): Ack {
    const s = this.s;
    switch (a.type) {
      case 'join': {
        if (String(a.code).trim() !== s.roomCode) return fail('Sai mã phòng');
        if (!s.joined.includes(token)) s.joined.push(token);
        this.changed();
        return ok;
      }
      case 'pick': {
        if (!s.joined.includes(token)) return fail('Chưa nhập mã phòng');
        if (!CLASS_IDS.includes(a.classId)) return fail('Class không tồn tại');
        if (s.phase !== 'lobby') {
          // Giữa trận chỉ được nhận lại một đội đang thi đấu mà chưa có máy (sau khi người dẫn gỡ máy cũ).
          if (this.classOf(token) || !s.teams.some((t) => t.classId === a.classId)) return fail('Trận đã bắt đầu, không đổi đội được');
          if (s.claims[a.classId]) return fail('Đội này đã có người nhận');
          s.claims[a.classId] = token;
          this.changed();
          return ok;
        }
        const owner = s.claims[a.classId];
        if (owner && owner !== token) return fail('Đội này đã có người nhận');
        const mine = this.classOf(token);
        if (mine) delete s.claims[mine];
        s.claims[a.classId] = token;
        this.changed();
        return ok;
      }
      case 'release': {
        if (s.phase !== 'lobby') return fail('Trận đã bắt đầu, không đổi đội được');
        const mine = this.classOf(token);
        if (mine) delete s.claims[mine];
        this.changed();
        return ok;
      }
      case 'answer': {
        const me = this.classOf(token);
        if (!me) return fail('Bạn chưa chọn đội');
        if (s.phase !== 'question') return fail('Đã hết giờ trả lời');
        const q = this.currentQuestion()!;
        const target = a.target && CLASS_IDS.includes(a.target) ? a.target : null;
        if (q.kind === 'sort') {
          const raw = Array.isArray(a.placements) ? a.placements : [];
          const placements = q.items.map((_, i) => {
            const b = raw[i];
            return typeof b === 'number' && Number.isInteger(b) && b >= 0 && b < q.buckets.length ? b : null;
          });
          if (placements.every((b) => b === null)) return fail('Hãy xếp ít nhất một thẻ');
          s.answers[me] = { placements, target, submittedAt: Date.now() };
        } else {
          const text = String(a.text ?? '').trim().slice(0, 60);
          if (!text) return fail('Hãy nhập câu trả lời');
          s.answers[me] = { text, target, submittedAt: Date.now() };
        }
        const alive = this.aliveIds();
        if (alive.length > 0 && alive.every((id) => s.answers[id])) {
          s.phase = 'locked';
          s.endsAt = null;
          this.changed();
          this.scheduleAutoReveal();
          return ok;
        }
        this.changed();
        return ok;
      }
      case 'tiebreak': {
        const me = this.classOf(token);
        const tb = s.tiebreak;
        if (s.phase !== 'tiebreak' || !tb || tb.revealed) return fail('Không trong câu phân định');
        if (!me || !tb.contenders.includes(me)) return fail('Đội bạn không tham gia phân định');
        if (tb.endsAt === null) return fail('Đã hết giờ');
        const value = Number(String(a.value).replace(',', '.'));
        if (!Number.isFinite(value)) return fail('Hãy nhập một con số');
        tb.guesses[me] = { value, submittedAt: Date.now() };
        if (tb.contenders.every((id) => tb.guesses[id])) {
          tb.endsAt = null;
          this.changed();
          this.scheduleAutoReveal();
          return ok;
        }
        this.changed();
        return ok;
      }
    }
    return fail('Yêu cầu không hợp lệ');
  }

  // ---------- người dẫn ----------
  host(a: HostAction): Ack {
    const s = this.s;
    switch (a.type) {
      case 'start': {
        if (s.phase !== 'lobby') return fail('Trận đã bắt đầu');
        const ids = CLASS_IDS.filter((id) => s.claims[id]);
        if (ids.length < 2) return fail('Cần ít nhất 2 đội');
        s.teams = ids.map(createTeam);
        s.questions = bank.questions.map(prepare);
        s.backupsUsed = 0;
        s.qIndex = -1;
        s.phase = 'intro';
        this.undo = [];
        this.changed();
        return ok;
      }
      case 'next': {
        if (s.phase === 'intro') return this.startQuestion(0);
        if (s.phase !== 'reveal') return fail('Chỉ chuyển câu sau khi đã công bố đáp án');
        const end = s.pendingEnd;
        if (end && end.status === 'winner') return this.finish(end.winner);
        if (end && end.status === 'tiebreak') return this.startTiebreak(end.contenders);
        return this.startQuestion(s.qIndex + 1);
      }
      case 'reveal': {
        if (s.phase === 'tiebreak') return this.revealTiebreak();
        if (s.phase !== 'question' && s.phase !== 'locked') return fail('Chưa có câu hỏi để công bố');
        return this.revealQuestion();
      }
      case 'pause': {
        if (s.phase !== 'question') return fail('Chỉ tạm dừng khi đang đếm giờ');
        if (s.paused) {
          s.paused = false;
          s.endsAt = Date.now() + (s.remainingMs ?? 0);
          s.remainingMs = null;
        } else {
          s.paused = true;
          s.remainingMs = Math.max(0, (s.endsAt ?? Date.now()) - Date.now());
          s.endsAt = null;
        }
        this.rearmTimer();
        this.changed();
        return ok;
      }
      case 'extend': {
        if (s.phase !== 'question' && s.phase !== 'locked') return fail('Không có câu hỏi đang mở');
        const ms = (a.seconds ?? 15) * 1000;
        if (s.paused) s.remainingMs = (s.remainingMs ?? 0) + ms;
        else s.endsAt = Math.max(s.endsAt ?? Date.now(), Date.now()) + ms;
        s.phase = 'question';
        this.rearmTimer();
        this.changed();
        return ok;
      }
      case 'swapBackup': {
        if (s.phase !== 'question' && s.phase !== 'locked') return fail('Chỉ thay câu khi chưa công bố');
        const backup = bank.backups[s.backupsUsed];
        if (!backup) return fail('Hết câu dự phòng');
        s.backupsUsed++;
        s.questions[s.qIndex] = prepare(backup);
        return this.startQuestion(s.qIndex);
      }
      case 'skip': {
        if (s.phase !== 'question' && s.phase !== 'locked') return fail('Chỉ bỏ qua khi chưa công bố');
        if (s.qIndex + 1 >= s.questions.length) {
          const end = checkEnd(s.teams, [], true);
          if (end.status === 'winner') return this.finish(end.winner);
          if (end.status === 'tiebreak') return this.startTiebreak(end.contenders);
        }
        return this.startQuestion(s.qIndex + 1);
      }
      case 'undo': {
        const prev = this.undo.pop();
        if (!prev) return fail('Không còn bước để hoàn tác');
        this.s = prev;
        this.rearmTimer();
        this.changed();
        return ok;
      }
      case 'adjustHp': {
        const t = s.teams.find((x) => x.classId === a.classId);
        if (!t) return fail('Đội không có trong trận');
        this.pushUndo();
        t.hp = Math.max(0, Math.min(t.maxHp, t.hp + Math.round(a.delta)));
        if (t.hp > 0 && !t.alive) {
          t.alive = true;
          t.eliminatedAt = null;
        } else if (t.hp === 0 && t.alive) {
          t.alive = false;
          t.eliminatedAt = Math.max(1, s.qIndex + 1);
        }
        this.changed();
        return ok;
      }
      case 'resetDevice': {
        delete s.claims[a.classId];
        this.changed();
        return ok;
      }
      case 'resetGame': {
        this.clearTimer();
        this.undo = [];
        this.s = freshState(s.roomCode, s.claims, s.joined);
        this.changed();
        return ok;
      }
      case 'newCode': {
        s.roomCode = randomCode();
        this.changed();
        return ok;
      }
    }
    return fail('Yêu cầu không hợp lệ');
  }

  private pushUndo() {
    this.undo.push(clone(this.s));
    if (this.undo.length > UNDO_LIMIT) this.undo.shift();
  }

  private startQuestion(index: number): Ack {
    const s = this.s;
    if (index >= s.questions.length) return fail('Hết câu hỏi');
    s.qIndex = index;
    s.answers = {};
    s.reveal = null;
    s.pendingEnd = null;
    s.paused = false;
    s.remainingMs = null;
    s.teams = onQuestionStart(s.teams);
    s.endsAt = Date.now() + GAME_CONFIG.answerSeconds * 1000;
    s.phase = 'question';
    this.rearmTimer();
    this.changed();
    return ok;
  }

  private revealQuestion(): Ack {
    const s = this.s;
    const q = this.currentQuestion()!;
    this.clearTimer();
    s.phase = 'locked';
    s.endsAt = null;
    s.paused = false;
    this.pushUndo();
    const { graded, correct, round } = gradeQuestion(q, s.answers, this.roundOf(q));
    const { teams, result, rawHp } = resolveQuestion(s.teams, graded, correct, round, s.qIndex + 1);
    for (const [id, r] of Object.entries(result.results) as [ClassId, NonNullable<RevealResult['results'][ClassId]>][]) {
      const raw = s.answers[id];
      if (raw?.placements) r.placements = raw.placements;
      if (raw?.text !== undefined) r.text = raw.text;
    }
    s.teams = teams;
    s.reveal = { ...result, explain: q.explain };
    const eliminatedNow = result.events.flatMap((e) => (e.type === 'eliminated' ? [e.team] : []));
    s.pendingEnd = checkEnd(teams, eliminatedNow, s.qIndex + 1 >= s.questions.length, rawHp);
    s.phase = 'reveal';
    this.changed();
    return ok;
  }

  private startTiebreak(contenders: ClassId[]): Ack {
    const s = this.s;
    s.tiebreak = {
      contenders,
      guesses: {},
      endsAt: Date.now() + GAME_CONFIG.tiebreakSeconds * 1000,
      revealed: false,
    };
    s.endsAt = s.tiebreak.endsAt;
    s.reveal = null;
    s.phase = 'tiebreak';
    this.rearmTimer();
    this.changed();
    return ok;
  }

  private revealTiebreak(): Ack {
    const s = this.s;
    const tb = s.tiebreak!;
    if (tb.revealed) return this.finish(s.winner!);
    this.clearTimer();
    tb.revealed = true;
    tb.endsAt = null;
    s.endsAt = null;
    s.winner = resolveTiebreak(tb.contenders, tb.guesses, bank.tiebreak.answer);
    this.changed();
    return ok;
  }

  private finish(winner: ClassId): Ack {
    const s = this.s;
    this.clearTimer();
    s.winner = winner;
    s.ranking = rank(s.teams, winner);
    s.endsAt = null;
    s.phase = 'end';
    this.changed();
    return ok;
  }

  // ---------- dữ liệu gửi xuống client ----------
  view(role: Role, token: string | null): ClientView {
    const s = this.s;
    const q = this.currentQuestion();
    const showQuestion = q && ['question', 'locked', 'reveal'].includes(s.phase);
    const round = q ? this.roundOf(q) : null;
    const showSolution = role === 'host' || s.phase === 'reveal';
    const oneDecimal = (n: number) => Math.round(n * 10) / 10;

    let question: PublicQuestion | null = null;
    if (showQuestion && q && round) {
      const unit = unitDamage(q, round);
      question = {
        id: q.id,
        number: s.qIndex + 1,
        total: s.questions.length,
        round: q.round,
        roundTitle: round.title,
        kind: q.kind,
        prompt: q.prompt,
        buckets: q.kind === 'sort' ? q.buckets : [],
        items: q.kind === 'sort' ? q.items.map((it) => it.text) : [],
        hit: oneDecimal(q.kind === 'fill' ? unit.hit * FILL_WEIGHT : unit.hit),
        wrong: oneDecimal(unit.wrong),
      };
      if (showSolution) {
        if (q.kind === 'sort') question.solution = q.items.map((it) => it.bucket);
        else question.fillAnswer = q.answers[0];
      }
    }

    const tb = s.tiebreak;
    const connected = CLASS_IDS.filter((id) => {
      const t = s.claims[id];
      return t && this.connected.has(t);
    });

    const view: ClientView = {
      role,
      phase: s.phase,
      serverNow: Date.now(),
      endsAt: s.endsAt,
      paused: s.paused,
      remainingMs: s.remainingMs,
      teams: s.teams,
      claimed: CLASS_IDS.filter((id) => s.claims[id]),
      connected,
      submitted: (Object.keys(s.answers) as ClassId[]).filter((id) => s.teams.some((t) => t.classId === id)),
      question,
      reveal: s.phase === 'reveal' ? s.reveal : null,
      tiebreak:
        s.phase === 'tiebreak' && tb
          ? {
              prompt: bank.tiebreak.prompt,
              unit: bank.tiebreak.unit,
              contenders: tb.contenders,
              submitted: Object.keys(tb.guesses) as ClassId[],
              ...(tb.revealed
                ? {
                    answer: bank.tiebreak.answer,
                    guesses: Object.fromEntries(Object.entries(tb.guesses).map(([k, g]) => [k, g!.value])),
                    explain: bank.tiebreak.explain,
                  }
                : {}),
            }
          : null,
      ranking: s.ranking,
      winner: s.phase === 'end' || tb?.revealed ? s.winner : null,
    };

    if (role === 'screen' || role === 'host') view.roomCode = s.roomCode;
    if (role === 'host') {
      view.host = {
        backupsLeft: bank.backups.length - s.backupsUsed,
        canUndo: this.undo.length > 0,
        questionCount: s.questions.length || bank.questions.length,
      };
    }
    if (role === 'player' && token) {
      const me = this.classOf(token);
      view.me = {
        joined: s.joined.includes(token),
        classId: me,
        answer: me ? (s.answers[me] ?? null) : null,
        tiebreakGuess: me && tb?.guesses[me] ? tb.guesses[me]!.value : null,
      };
    }
    return view;
  }
}
