export type ClassId =
  | 'binh-dang'
  | 'tu-quyet'
  | 'lien-hiep-cong-nhan'
  | 'tach-ra'
  | 'lien-hiep'
  | 'y-thuc';

export type Phase =
  | 'lobby' // vào phòng, chọn class
  | 'intro' // màn chiếu giới thiệu 6 class
  | 'question' // đang đếm giờ
  | 'locked' // hết giờ, chờ người dẫn công bố
  | 'reveal' // công bố đáp án + diễn đòn đánh + thẻ kiến thức
  | 'tiebreak' // câu phân định đang đếm giờ
  | 'end';

export type TachRaState = 'ready' | 'armed' | 'active' | 'spent';

export interface TeamState {
  classId: ClassId;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Số thứ tự câu (1-based) mà đội bị loại. */
  eliminatedAt: number | null;
  tachRa: TachRaState;
  stats: { dealt: number; taken: number; perfect: number };
}

export interface Answer {
  choices: number[];
  target: ClassId | null;
  submittedAt: number;
}

export type RevealEvent =
  | {
      type: 'hit';
      from: ClassId;
      to: ClassId;
      /** Sát thương thực nhận. */
      amount: number;
      /** Sát thương trước giảm trừ. */
      raw: number;
      autoTarget: boolean;
      bonus: 'binh-dang' | 'tu-quyet' | null;
      mitigated: 'tach-ra' | 'lien-hiep' | null;
    }
  | { type: 'reflect'; from: ClassId; to: ClassId; amount: number }
  | { type: 'self'; team: ClassId; amount: number; wrong: number }
  | { type: 'heal'; team: ClassId; amount: number }
  | { type: 'tach-ra-armed'; team: ClassId }
  | { type: 'eliminated'; team: ClassId };

export interface TeamResult {
  answered: boolean;
  choices: number[];
  target: ClassId | null;
  autoTarget: boolean;
  correctCount: number;
  wrongCount: number;
  perfect: boolean;
}

export interface RevealResult {
  correct: number[];
  results: Partial<Record<ClassId, TeamResult>>;
  events: RevealEvent[];
  hpBefore: Partial<Record<ClassId, number>>;
  hpAfter: Partial<Record<ClassId, number>>;
  explain: string;
}

export interface PublicQuestion {
  id: string;
  number: number; // 1-based
  total: number;
  round: number;
  roundTitle: string;
  prompt: string;
  options: string[];
  correctCount: number;
  /** Chỉ gửi cho người dẫn. */
  correct?: number[];
  hit: number;
  wrong: number;
}

export interface TiebreakPublic {
  prompt: string;
  unit: string;
  contenders: ClassId[];
  submitted: ClassId[];
  /** Có sau khi công bố. */
  answer?: number;
  guesses?: Partial<Record<ClassId, number>>;
  explain?: string;
}

export interface RankRow {
  classId: ClassId;
  place: number;
  hp: number;
  eliminatedAt: number | null;
  dealt: number;
}

export type Role = 'screen' | 'host' | 'player';

export interface ClientView {
  role: Role;
  phase: Phase;
  serverNow: number;
  endsAt: number | null;
  paused: boolean;
  remainingMs: number | null;
  roomCode?: string;
  teams: TeamState[];
  /** Class đã có đội nhận. */
  claimed: ClassId[];
  connected: ClassId[];
  submitted: ClassId[];
  question: PublicQuestion | null;
  reveal: RevealResult | null;
  tiebreak: TiebreakPublic | null;
  ranking: RankRow[] | null;
  winner: ClassId | null;
  /** Người chơi: đã nhập đúng mã phòng chưa và đang điều khiển class nào. */
  me?: { joined: boolean; classId: ClassId | null; answer: Answer | null; tiebreakGuess: number | null };
  /** Người dẫn. */
  host?: { backupsLeft: number; canUndo: boolean; questionCount: number };
}

export interface Ack {
  ok: boolean;
  error?: string;
}
