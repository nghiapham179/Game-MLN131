/**
 * Chạy thử trọn một trận qua Socket.IO: 1 người dẫn + 6 đội bot.
 * Cần server đang chạy. Dùng: npm run bots -- [url] [hostKey]
 */
import { io, type Socket } from 'socket.io-client';
import { CLASS_IDS } from '../../shared/classes';
import type { Ack, ClientView } from '../../shared/types';

const URL = process.argv[2] || 'http://localhost:3001';
const KEY = process.argv[3] || 'mln131';
/** Dừng sau khi công bố câu N (để xem màn chiếu giữa trận). 0 = chạy hết. */
const STOP_AT = Number(process.argv[4]) || 0;
/** 'question' = dừng khi câu N đang mở, chưa công bố. */
const STOP_PHASE = process.argv[5] || 'reveal';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function connect(auth: Record<string, string>) {
  const socket = io(URL, { auth, transports: ['websocket'] });
  const state: { view: ClientView | null } = { view: null };
  socket.on('view', (v: ClientView) => (state.view = v));
  return { socket, state };
}
const emit = (s: Socket, ev: string, payload: unknown) =>
  new Promise<Ack>((resolve) => s.emit(ev, payload, (r: Ack) => resolve(r)));

async function main() {
  const host = connect({ role: 'host', key: KEY });
  await wait(400);
  const hv = () => host.state.view!;
  if (!host.state.view) throw new Error('Không kết nối được người dẫn');

  const reset = await emit(host.socket, 'host', { type: 'resetGame' });
  console.log('reset', reset);
  for (const id of CLASS_IDS) await emit(host.socket, 'host', { type: 'resetDevice', classId: id });
  const code = hv().roomCode!;
  console.log('mã phòng', code);

  const bots = CLASS_IDS.map((id, i) => ({ id, ...connect({ role: 'player', token: `bot-${i}-${Date.now()}` }) }));
  await wait(400);

  const wrong = await emit(bots[0].socket, 'player', { type: 'join', code: '0000' });
  console.log('sai mã →', wrong);
  for (const b of bots) {
    const j = await emit(b.socket, 'player', { type: 'join', code });
    const p = await emit(b.socket, 'player', { type: 'pick', classId: b.id });
    if (!j.ok || !p.ok) throw new Error(`bot ${b.id} không vào được: ${j.error ?? p.error}`);
  }
  const dup = await emit(bots[1].socket, 'player', { type: 'pick', classId: bots[0].id });
  console.log('nhận trùng đội →', dup);

  console.log('start', await emit(host.socket, 'host', { type: 'start' }));
  console.log('next (intro → câu 1)', await emit(host.socket, 'host', { type: 'next' }));

  for (let guard = 0; guard < 30; guard++) {
    await wait(150);
    const v = hv();
    if (v.phase === 'end') break;
    if (v.phase === 'tiebreak') {
      for (const b of bots) {
        if (v.tiebreak?.contenders.includes(b.id)) {
          await emit(b.socket, 'player', { type: 'tiebreak', value: 70 + Math.random() * 30 });
        }
      }
      await emit(host.socket, 'host', { type: 'reveal' });
      await wait(100);
      console.log('phân định →', hv().winner);
      await emit(host.socket, 'host', { type: 'reveal' });
      continue;
    }
    if (v.phase === 'question') {
      const q = v.question!;
      if (STOP_AT && q.number === STOP_AT && STOP_PHASE === 'question') {
        // để 3 đội nộp bài rồi dừng
        for (const b of bots.slice(0, 3)) await emit(b.socket, 'player', { type: 'answer', choices: [0, 1], target: null });
        console.log(`dừng ở câu ${q.number} (đang mở)`);
        process.exit(0);
      }
      if (q.correct === undefined) throw new Error('người dẫn phải thấy đáp án');
      const alive = v.teams.filter((t) => t.alive).map((t) => t.classId);
      for (const b of bots) {
        if (!alive.includes(b.id)) continue;
        const bv = b.state.view!;
        if (bv.question?.correct) throw new Error('người chơi không được thấy đáp án trước');
        const choices = q.options.map((_, i) => i).filter((i) => (q.correct!.includes(i) ? Math.random() < 0.75 : Math.random() < 0.15));
        const foes = alive.filter((x) => x !== b.id);
        const target = Math.random() < 0.7 ? foes[Math.floor(Math.random() * foes.length)] : null;
        const r = await emit(b.socket, 'player', { type: 'answer', choices, target });
        if (!r.ok) throw new Error(`nộp bài lỗi: ${r.error}`);
      }
      await wait(100);
      if (hv().phase !== 'locked') throw new Error(`đủ bài nộp mà chưa khoá, pha: ${hv().phase}`);
      await emit(host.socket, 'host', { type: 'reveal' });
      await wait(100);
      const rv = hv();
      const line = rv.teams.map((t) => `${t.classId.slice(0, 6)}:${String(t.hp).padStart(3)}${t.alive ? '' : '✗'}`).join(' ');
      console.log(`câu ${String(q.number).padStart(2)} | ${rv.reveal!.events.length} sự kiện | ${line}`);
      if (STOP_AT && q.number === STOP_AT) {
        console.log(`dừng sau khi công bố câu ${q.number}`);
        process.exit(0);
      }
      if (q.number === 3) {
        // thử hoàn tác rồi công bố lại
        const u = await emit(host.socket, 'host', { type: 'undo' });
        await wait(100);
        console.log('  undo', u, '→ pha', hv().phase);
        await emit(host.socket, 'host', { type: 'reveal' });
        await wait(100);
      }
      const n = await emit(host.socket, 'host', { type: 'next' });
      if (!n.ok) throw new Error(`next lỗi: ${n.error}`);
    }
  }

  const end = hv();
  console.log('\nKẾT THÚC: pha', end.phase, '| thắng:', end.winner);
  console.log(end.ranking?.map((r) => `${r.place}. ${r.classId} (${r.hp} máu, gây ${r.dealt})`).join('\n'));
  if (end.phase !== 'end' || !end.winner) throw new Error('trận chưa kết thúc đúng');

  host.socket.close();
  bots.forEach((b) => b.socket.close());
  console.log('\nOK: chạy hết trận không lỗi');
}

main().catch((e) => {
  console.error('LỖI:', e);
  process.exit(1);
});
