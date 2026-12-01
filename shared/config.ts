/** Thông số trận đấu. Chỉnh bằng `npm run simulate`. */
export const GAME_CONFIG = {
  answerSeconds: 30,
  tiebreakSeconds: 20,
  /** Hết giờ (hoặc đủ đội chốt) thì tự công bố sau ngần này ms, để màn chiếu kịp hiện "Hết giờ". 0 = tắt, người dẫn tự bấm. */
  autoRevealDelayMs: 1500,
  /** Sát thương cơ bản mỗi đáp án đúng / mỗi đáp án sai, theo vòng. */
  rounds: {
    1: { hit: 5, wrong: 3, title: 'Khái niệm & đặc trưng' },
    2: { hit: 6, wrong: 3, title: 'Quan điểm Mác – Lênin' },
    3: { hit: 7, wrong: 4, title: 'Dân tộc ở Việt Nam' },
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
