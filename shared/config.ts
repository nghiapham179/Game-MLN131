/** Thông số trận đấu. Chỉnh bằng `npm run simulate`. */
export const GAME_CONFIG = {
  answerSeconds: 30,
  tiebreakSeconds: 20,
  /** Hết giờ (hoặc đủ đội chốt) thì tự công bố sau ngần này ms, để màn chiếu kịp hiện "Hết giờ". 0 = tắt, người dẫn tự bấm. */
  autoRevealDelayMs: 1500,
  /** Sát thương cơ bản theo vòng. wrong = 0: trả lời sai không bị trừ máu. */
  rounds: {
    1: { hit: 8, wrong: 0, title: 'Khái niệm & đặc trưng' },
    2: { hit: 9, wrong: 0, title: 'Quan điểm Mác – Lênin' },
    3: { hit: 10, wrong: 0, title: 'Dân tộc ở Việt Nam' },
  } as Record<number, { hit: number; wrong: number; title: string }>,
  perfectHeal: 5,
  passives: {
    binhDangBonus: 0.3,
    tuQuyetPerfectMult: 1.5,
    lienHiepCongNhanHeal: 10,
    tachRaThreshold: 30,
    lienHiepReduction: 0.3,
    lienHiepMinAttackers: 2,
    yThucReflect: 0.3,
  },
};

export type GameConfig = typeof GAME_CONFIG;
