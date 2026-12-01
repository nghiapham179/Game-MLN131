/** Hiệu ứng âm thanh tổng hợp bằng WebAudio, không cần file. Chỉ màn chiếu dùng. */
let ctx: AudioContext | null = null;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (on && !ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  void ctx?.resume();
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.18, delay = 0, slideTo?: number) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  tick: () => tone(880, 0.06, 'square', 0.06),
  start: () => {
    tone(523, 0.12, 'triangle');
    tone(784, 0.18, 'triangle', 0.18, 0.1);
  },
  hit: (big = false) => tone(big ? 180 : 240, big ? 0.28 : 0.18, 'sawtooth', big ? 0.2 : 0.14, 0, 70),
  block: () => tone(1200, 0.12, 'triangle', 0.12, 0, 900),
  heal: () => {
    tone(660, 0.14, 'sine', 0.14);
    tone(990, 0.2, 'sine', 0.12, 0.08);
  },
  elim: () => tone(300, 0.6, 'sawtooth', 0.18, 0, 50),
  fanfare: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, i * 0.13)),
};
