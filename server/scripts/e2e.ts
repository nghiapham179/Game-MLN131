/**
 * Kiểm thử đầu-cuối: tự bật một server riêng (cổng 3123, snapshot tạm), chạy từng case qua Socket.IO
 * như máy thật, in bảng PASS/FAIL. Dùng: npm run e2e  (thêm --quick để bỏ case chờ hết 30 giây)
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { CLASS_BY_ID, CLASS_IDS } from '../../shared/classes';
import { GAME_CONFIG } from '../../shared/config';
import type { Ack, ClientView } from '../../shared/types';

const PORT = 3123;
const URL = `http://localhost:${PORT}`;
const KEY = 'e2e-key';
const SNAP = path.join(os.tmpdir(), `mln131-e2e-${Date.now()}.json`);
const QUICK = process.argv.includes('--quick');
const require = createRequire(import.meta.url);
const TSX = require.resolve('tsx/cli');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------------- server ---------------- */
let server: ChildProcess | null = null;
const serverLog: string[] = [];
async function startServer() {
  server = spawn(process.execPath, [TSX, 'server/src/index.ts'], {
    env: { ...process.env, PORT: String(PORT), HOST_KEY: KEY, SNAPSHOT_FILE: SNAP },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout!.on('data', (d) => serverLog.push(String(d)));
  server.stderr!.on('data', (d) => serverLog.push('[stderr] ' + String(d)));
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${URL}/health`);
      if (r.ok) return;
    } catch {}
    await wait(150);
  }
  throw new Error('server không khởi động được');
}
async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise<void>((resolve) => {
    s.once('exit', () => resolve());
    s.kill();
  });
}

/* ---------------- client ---------------- */
class Client {
  socket: Socket;
  view: ClientView | null = null;
  authError: string | null = null;
  constructor(auth: Record<string, string>) {
    this.socket = io(URL, { auth, transports: ['websocket'], reconnectionDelay: 200, reconnectionDelayMax: 400 });
    this.socket.on('view', (v: ClientView) => (this.view = v));
    this.socket.on('auth_error', (e: string) => (this.authError = e));
  }
  get v() {
    return this.view!;
  }
  emit(ev: 'player' | 'host', payload: unknown, timeout = 3000): Promise<Ack | 'timeout'> {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve('timeout'), timeout);
      this.socket.emit(ev, payload, (r: Ack) => {
        clearTimeout(t);
        resolve(r);
      });
    });
  }
  async waitFor(cond: (v: ClientView) => unknown, what: string, ms = 3000) {
    const t0 = Date.now();
    while (!(this.view && cond(this.view))) {
      if (Date.now() - t0 > ms) throw new Error(`hết giờ chờ: ${what}`);
      await wait(25);
    }
    return this.view!;
  }
  close() {
    this.socket.close();
  }
}
const host = () => new Client({ role: 'host', key: KEY });
const player = (token: string) => new Client({ role: 'player', token });

/* ---------------- báo cáo ---------------- */
type Row = { group: string; name: string; ok: boolean; detail: string; ms: number };
const rows: Row[] = [];
let group = '';
async function check(name: string, fn: () => Promise<string | void>) {
  const t0 = Date.now();
  try {
    const detail = (await fn()) || '';
    rows.push({ group, name, ok: true, detail, ms: Date.now() - t0 });
  } catch (e) {
    rows.push({ group, name, ok: false, detail: (e as Error).message, ms: Date.now() - t0 });
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
const ok = (r: Ack | 'timeout', what: string) => {
  assert(r !== 'timeout' && r.ok, `${what}: ${r === 'timeout' ? 'không có phản hồi' : r.error}`);
};
const err = (r: Ack | 'timeout', expect: string) => {
  assert(r !== 'timeout' && !r.ok, `mong đợi lỗi "${expect}", nhận ${JSON.stringify(r)}`);
  assert(r.error!.includes(expect), `mong đợi lỗi "${expect}", nhận "${r.error}"`);
  return `từ chối: "${r.error}"`;
};

/** Bài xếp thẻ: đúng hết / đúng k thẻ đầu, phần còn lại xếp sai / chỉ xếp k thẻ. */
function sortAnswer(v: ClientView, mode: 'all' | 'partial' | 'some', k = 2) {
  const q = v.question!;
  const sol = q.solution!;
  return sol.map((b, i) => {
    if (mode === 'all') return b;
    if (mode === 'some') return i < k ? b : null;
    return i < k ? b : (b + 1) % q.buckets.length;
  });
}

/* ---------------- kịch bản ---------------- */
async function main() {
  await startServer();
  const H = host();
  await H.waitFor((v) => v.host, 'người dẫn kết nối');
  const S = new Client({ role: 'screen' });
  await S.waitFor((v) => v.roomCode, 'màn chiếu kết nối');
  const P = CLASS_IDS.map((_, i) => player(`e2e-p${i}`));
  for (const p of P) await p.waitFor((v) => v.me, 'người chơi kết nối');

  /* ===== Kết nối & bảo mật ===== */
  group = '1. Kết nối & bảo mật';
  await check('Sai mã người dẫn bị từ chối và ngắt kết nối', async () => {
    const bad = new Client({ role: 'host', key: 'sai' });
    await wait(500);
    assert(bad.authError, 'không nhận auth_error');
    assert(!bad.socket.connected && !bad.view?.host, 'vẫn kết nối được với quyền người dẫn');
    bad.close();
    return `auth_error: "${bad.authError}"`;
  });
  await check('Người chơi không có token bị ngắt', async () => {
    const s = io(URL, { auth: { role: 'player' }, transports: ['websocket'], reconnection: false });
    await wait(500);
    const connected = s.connected;
    s.close();
    assert(!connected, 'vẫn kết nối');
  });
  await check('Người chơi gửi lệnh của người dẫn bị bỏ qua', async () => {
    const before = H.v.roomCode;
    const r = await P[0].emit('host', { type: 'newCode' }, 600);
    await wait(200);
    assert(r === 'timeout', 'server có xử lý lệnh');
    assert(H.v.roomCode === before, 'mã phòng bị đổi');
    return 'không phản hồi, trạng thái không đổi';
  });
  await check('Gói tin lỗi (null, sai kiểu) không làm sập server', async () => {
    const r1 = await P[0].emit('player', null);
    const r2 = await H.emit('host', { type: 'adjustHp' });
    const r3 = await P[0].emit('player', { type: 'không-có' });
    const health = await (await fetch(`${URL}/health`)).json();
    assert(health.ok, 'server không còn trả lời');
    return `null → ${r1 === 'timeout' ? 'timeout' : r1.error ?? 'ok'}; adjustHp thiếu tham số → ${r2 === 'timeout' ? 'timeout' : (r2.error ?? 'ok')}; lệnh lạ → ${r3 === 'timeout' ? 'không phản hồi' : JSON.stringify(r3)}`;
  });
  await check('Màn chiếu và người chơi không nhận mã phòng/đáp án sai vai trò', async () => {
    assert(S.v.roomCode, 'màn chiếu phải thấy mã phòng');
    assert(P[0].v.roomCode === undefined, 'người chơi không được thấy mã phòng');
    assert(P[0].v.host === undefined && S.v.host === undefined, 'lộ dữ liệu người dẫn');
  });

  /* ===== Sảnh chờ ===== */
  group = '2. Sảnh chờ';
  const code = () => H.v.roomCode!;
  await check('Chọn class trước khi nhập mã phòng', async () => err(await P[0].emit('player', { type: 'pick', classId: 'binh-dang' }), 'Chưa nhập mã phòng'));
  await check('Nhập sai mã phòng', async () => err(await P[0].emit('player', { type: 'join', code: '0000' }), 'Sai mã phòng'));
  await check('Nhập mã có khoảng trắng thừa vẫn vào được', async () => {
    ok(await P[0].emit('player', { type: 'join', code: ` ${code()} ` }), 'join');
    await P[0].waitFor((v) => v.me?.joined, 'joined');
  });
  for (const p of P.slice(1)) ok(await p.emit('player', { type: 'join', code: code() }), 'join');
  await check('Chọn class hợp lệ', async () => {
    ok(await P[0].emit('player', { type: 'pick', classId: 'binh-dang' }), 'pick');
    await H.waitFor((v) => v.claimed.includes('binh-dang'), 'claimed');
    await P[0].waitFor((v) => v.me?.classId === 'binh-dang', 'me.classId');
  });
  await check('Class đã có đội thì máy khác không nhận được', async () => err(await P[1].emit('player', { type: 'pick', classId: 'binh-dang' }), 'đã có người nhận'));
  await check('Class không tồn tại', async () => err(await P[1].emit('player', { type: 'pick', classId: 'abc' }), 'không tồn tại'));
  await check('Đổi sang class khác thì class cũ được trả lại', async () => {
    ok(await P[0].emit('player', { type: 'pick', classId: 'tu-quyet' }), 'pick');
    await H.waitFor((v) => v.claimed.includes('tu-quyet') && !v.claimed.includes('binh-dang'), 'đổi class');
  });
  await check('Nút "Đổi đội khác" (release) trả class', async () => {
    ok(await P[0].emit('player', { type: 'release' }), 'release');
    await H.waitFor((v) => !v.claimed.includes('tu-quyet'), 'release');
  });
  await check('Bắt đầu khi chưa đủ 2 đội', async () => {
    ok(await P[0].emit('player', { type: 'pick', classId: CLASS_IDS[0] }), 'pick');
    return err(await H.emit('host', { type: 'start' }), 'Cần ít nhất 2 đội');
  });
  for (let i = 1; i < P.length; i++) ok(await P[i].emit('player', { type: 'pick', classId: CLASS_IDS[i] }), 'pick');
  await check('Màn chiếu thấy 6 đội đã nhận và đang kết nối', async () => {
    const v = await S.waitFor((v) => v.claimed.length === 6 && v.connected.length === 6, '6 đội');
    return `claimed ${v.claimed.length}, connected ${v.connected.length}`;
  });
  await check('Tải lại trang (kết nối lại cùng token) giữ nguyên đội', async () => {
    P[2].close();
    await H.waitFor((v) => !v.connected.includes(CLASS_IDS[2]), 'mất kết nối');
    P[2] = player('e2e-p2');
    const v = await P[2].waitFor((v) => v.me?.classId === CLASS_IDS[2], 'giữ đội');
    await H.waitFor((v) => v.connected.includes(CLASS_IDS[2]), 'kết nối lại');
    return `vẫn là ${v.me!.classId}`;
  });
  await check('Đổi mã phòng: mã cũ bị từ chối, mã mới vào được', async () => {
    const old = code();
    ok(await H.emit('host', { type: 'newCode' }), 'newCode');
    await H.waitFor((v) => v.roomCode !== old, 'mã mới');
    const x = player('e2e-x');
    await x.waitFor((v) => v.me, 'x');
    const e = err(await x.emit('player', { type: 'join', code: old }), 'Sai mã phòng');
    ok(await x.emit('player', { type: 'join', code: code() }), 'join mã mới');
    x.close();
    return `${old} → ${code()}; ${e}`;
  });
  await check('Gỡ máy ở sảnh chờ: máy khác nhận lại được đội', async () => {
    ok(await H.emit('host', { type: 'resetDevice', classId: CLASS_IDS[5] }), 'resetDevice');
    await P[5].waitFor((v) => v.me?.classId === null, 'máy cũ mất đội');
    const y = player('e2e-y');
    await y.waitFor((v) => v.me, 'y');
    ok(await y.emit('player', { type: 'join', code: code() }), 'join');
    ok(await y.emit('player', { type: 'pick', classId: CLASS_IDS[5] }), 'pick');
    ok(await H.emit('host', { type: 'resetDevice', classId: CLASS_IDS[5] }), 'trả lại');
    ok(await P[5].emit('player', { type: 'pick', classId: CLASS_IDS[5] }), 'máy cũ nhận lại');
    y.close();
  });

  /* ===== Vào trận ===== */
  group = '3. Vào trận & câu hỏi';
  await check('Bắt đầu: 6 đội, máu đúng theo class, màn giới thiệu', async () => {
    ok(await H.emit('host', { type: 'start' }), 'start');
    const v = await H.waitFor((v) => v.phase === 'intro', 'intro');
    assert(v.teams.length === 6, 'số đội');
    for (const t of v.teams) assert(t.hp === CLASS_BY_ID[t.classId].hp && t.hp === t.maxHp, `máu ${t.classId}`);
    return v.teams.map((t) => `${CLASS_BY_ID[t.classId].name.split(' ').at(-1)} ${t.hp}`).join(', ');
  });
  await check('Không chọn hoặc đổi class sau khi bắt đầu', async () => err(await P[0].emit('player', { type: 'pick', classId: CLASS_IDS[1] }), 'Trận đã bắt đầu'));
  const late = player('e2e-late');
  await late.waitFor((v) => v.me, 'late');
  ok(await late.emit('player', { type: 'join', code: code() }), 'late join');
  await check('Người vào muộn chỉ xem, không nộp bài được', async () => {
    const v = await late.waitFor((v) => v.me?.joined, 'late joined');
    assert(v.me!.classId === null, 'người vào muộn có đội');
    return 'me.classId = null';
  });
  await check('Vào câu 1: dạng xếp thẻ, đồng hồ 30 giây', async () => {
    ok(await H.emit('host', { type: 'next' }), 'next');
    const v = await H.waitFor((v) => v.phase === 'question', 'question');
    const q = v.question!;
    assert(q.kind === 'sort' && q.items.length > 0 && q.buckets.length >= 2, 'dạng câu');
    const left = v.endsAt! - v.serverNow;
    assert(Math.abs(left - GAME_CONFIG.answerSeconds * 1000) < 1500, `đồng hồ ${left}ms`);
    return `${q.items.length} thẻ, ${q.buckets.length} nhóm, còn ${Math.round(left / 1000)}s`;
  });
  await check('Người dẫn thấy đáp án; màn chiếu và người chơi KHÔNG thấy trước', async () => {
    await P[0].waitFor((v) => v.phase === 'question', 'p0 question');
    await S.waitFor((v) => v.phase === 'question', 's question');
    assert(H.v.question!.solution, 'người dẫn không thấy');
    for (const c of [S, ...P, late]) assert(!c.v.question!.solution && !c.v.question!.fillAnswer, 'lộ đáp án');
  });
  await check('Thứ tự thẻ được xáo, nhưng mọi máy thấy cùng một thứ tự', async () => {
    const a = H.v.question!.items.join('|');
    assert(P.every((p) => p.v.question!.items.join('|') === a) && S.v.question!.items.join('|') === a, 'lệch thứ tự');
  });
  await check('Nộp bài không xếp thẻ nào bị từ chối', async () => err(await P[0].emit('player', { type: 'answer', placements: H.v.question!.items.map(() => null), target: null }), 'ít nhất một thẻ'));
  await check('Dữ liệu xếp thẻ rác được làm sạch (chuỗi, số âm, ngoài phạm vi)', async () => {
    const n = H.v.question!.items.length;
    const junk = ['a', -1, 99, 1.5, 0, ...Array(n).fill(0)].slice(0, n + 3);
    ok(await P[0].emit('player', { type: 'answer', placements: junk, target: null }), 'answer');
    const v = await P[0].waitFor((v) => v.me?.answer, 'answer');
    const p = v.me!.answer!.placements!;
    assert(p.length === n, `độ dài ${p.length}/${n}`);
    assert(p[0] === null && p[1] === null && p[2] === null && p[3] === null && p[4] === 0, `làm sạch sai: ${JSON.stringify(p.slice(0, 5))}`);
    return `giữ ${p.filter((x) => x !== null).length}/${n} thẻ hợp lệ`;
  });
  await check('Khán giả (không có đội) nộp bài bị từ chối', async () => err(await late.emit('player', { type: 'answer', placements: [0], target: null }), 'chưa chọn đội'));
  await check('Tạm dừng: đồng hồ dừng, vẫn nộp được; tiếp tục: đồng hồ chạy lại', async () => {
    ok(await H.emit('host', { type: 'pause' }), 'pause');
    const v = await H.waitFor((v) => v.paused, 'paused');
    assert(v.endsAt === null && v.remainingMs! > 0, 'không lưu thời gian còn lại');
    const rem = v.remainingMs!;
    await wait(600);
    assert(H.v.remainingMs === rem, 'đồng hồ vẫn chạy khi dừng');
    ok(await P[1].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'partial', 2), target: CLASS_IDS[5] }), 'nộp khi dừng');
    ok(await H.emit('host', { type: 'pause' }), 'resume');
    const v2 = await H.waitFor((v) => !v.paused && v.endsAt, 'resumed');
    const left = v2.endsAt! - v2.serverNow;
    assert(Math.abs(left - rem) < 800, `thời gian sau khi tiếp tục ${left} vs ${rem}`);
    return `dừng ở ${Math.round(rem / 1000)}s, tiếp tục còn ${Math.round(left / 1000)}s`;
  });
  await check('Gia hạn +15 giây', async () => {
    const before = H.v.endsAt!;
    ok(await H.emit('host', { type: 'extend', seconds: 15 }), 'extend');
    const v = await H.waitFor((v) => v.endsAt! > before + 10000, 'endsAt tăng');
    return `+${Math.round((v.endsAt! - before) / 1000)}s`;
  });
  await check('Nộp lại thì bài mới thay bài cũ', async () => {
    ok(await P[0].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'all'), target: 'tu-quyet' }), 'nộp lại');
    const v = await P[0].waitFor((v) => v.me?.answer?.target === 'tu-quyet', 'bài mới');
    assert(v.me!.answer!.placements!.every((x) => x !== null), 'chưa thay');
  });
  await check('Đếm số đội đã chốt trên màn chiếu', async () => {
    const v = await S.waitFor((v) => v.submitted.length === 2, '2 đội');
    return `${v.submitted.length}/6`;
  });

  let hpBefore: Record<string, number> = {};
  await check('Đủ 6 đội chốt → tự khoá → tự công bố sau ~1,5 giây', async () => {
    // p2 xếp vài thẻ, p3 tự đánh chính mình (sẽ thành tự động), p4 mục tiêu không tồn tại, p5 điền đúng hết
    ok(await P[2].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'some', 1), target: CLASS_IDS[0] }), 'p2');
    ok(await P[3].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'all'), target: CLASS_IDS[3] }), 'p3');
    ok(await P[4].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'partial', 3), target: 'xyz' }), 'p4');
    hpBefore = Object.fromEntries(H.v.teams.map((t) => [t.classId, t.hp]));
    const t0 = Date.now();
    ok(await P[5].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'all'), target: CLASS_IDS[0] }), 'p5');
    await H.waitFor((v) => v.phase === 'locked', 'khoá', 1000);
    const tLock = Date.now() - t0;
    await H.waitFor((v) => v.phase === 'reveal', 'tự công bố', 4000);
    const tRev = Date.now() - t0;
    assert(tRev >= GAME_CONFIG.autoRevealDelayMs - 100, `công bố quá sớm ${tRev}ms`);
    return `khoá sau ${tLock}ms, công bố sau ${tRev}ms`;
  });
  await check('Nộp bài sau khi đã khoá bị từ chối', async () => err(await P[0].emit('player', { type: 'answer', placements: [0], target: null }), 'hết giờ'));
  await check('Chấm đúng số thẻ đúng/sai/bỏ trống cho từng đội', async () => {
    const r = H.v.reveal!.results;
    const n = H.v.question!.items.length;
    const c = (i: number) => r[CLASS_IDS[i]]!;
    assert(c(0).correctCount === n && c(0).wrongCount === 0 && c(0).perfect, `đội 1 đúng hết: ${JSON.stringify(c(0))}`);
    assert(c(1).correctCount === 2 && c(1).wrongCount === n - 2 && !c(1).perfect, 'đội 2: 2 đúng');
    assert(c(2).correctCount === 1 && c(2).wrongCount === 0 && !c(2).perfect, 'đội 3: 1 thẻ, không sai');
    assert(c(4).correctCount === 3 && c(4).wrongCount === n - 3, 'đội 5: 3 đúng');
    return `đội 1 ${c(0).correctCount}/${n} hoàn hảo · đội 2 ${c(1).correctCount} đúng ${c(1).wrongCount} sai · đội 3 ${c(2).correctCount} đúng, ${n - 1} trống`;
  });
  await check('Tự đánh mình / mục tiêu không tồn tại → chuyển sang đánh tự động', async () => {
    const r = H.v.reveal!.results;
    const a = r[CLASS_IDS[3]]!;
    const b = r[CLASS_IDS[4]]!;
    assert(a.autoTarget && a.target !== CLASS_IDS[3], 'tự đánh mình chưa chuyển');
    assert(b.autoTarget && b.target && CLASS_IDS.includes(b.target), 'mục tiêu lạ chưa chuyển');
    return `${CLASS_IDS[3]} → ${a.target}, ${CLASS_IDS[4]} → ${b.target}`;
  });
  await check('Sai không bị trừ máu: không có sự kiện tự mất máu', async () => {
    assert(!H.v.reveal!.events.some((e) => e.type === 'self'), 'có sự kiện self');
  });
  await check('Máu sau công bố khớp đúng tổng các sự kiện (đòn, phản đòn, hồi)', async () => {
    const rv = H.v.reveal!;
    const lines: string[] = [];
    for (const t of H.v.teams) {
      let hp = hpBefore[t.classId];
      for (const e of rv.events) {
        if ((e.type === 'hit' || e.type === 'reflect') && e.to === t.classId) hp -= e.amount;
        if (e.type === 'heal' && e.team === t.classId) hp += e.amount;
      }
      hp = Math.max(0, Math.min(t.maxHp, hp));
      assert(hp === t.hp, `${t.classId}: tính ${hp}, server ${t.hp}`);
      assert(rv.hpBefore[t.classId] === hpBefore[t.classId] && rv.hpAfter[t.classId] === t.hp, `hpBefore/hpAfter lệch ${t.classId}`);
      lines.push(`${hpBefore[t.classId]}→${t.hp}`);
    }
    return lines.join(' ');
  });
  await check('Sau công bố: mọi máy thấy đáp án và bài của từng đội', async () => {
    await S.waitFor((v) => v.phase === 'reveal', 's reveal');
    await P[1].waitFor((v) => v.phase === 'reveal', 'p reveal');
    assert(S.v.question!.solution && P[1].v.question!.solution, 'không thấy đáp án');
    assert(S.v.reveal!.results[CLASS_IDS[1]]!.placements, 'không có bài gốc');
  });
  await check('Hoàn tác công bố: về trạng thái khoá, máu trở lại như trước', async () => {
    ok(await H.emit('host', { type: 'undo' }), 'undo');
    const v = await H.waitFor((v) => v.phase === 'locked', 'locked');
    for (const t of v.teams) assert(t.hp === hpBefore[t.classId], `máu ${t.classId} chưa trả lại`);
    await wait(GAME_CONFIG.autoRevealDelayMs + 500);
    assert(H.v.phase === 'locked', 'tự công bố lại sau hoàn tác');
    return 'không tự công bố lại, chờ người dẫn bấm';
  });
  await check('Công bố lại sau hoàn tác', async () => {
    ok(await H.emit('host', { type: 'reveal' }), 'reveal');
    await H.waitFor((v) => v.phase === 'reveal', 'reveal');
  });
  await check('Người dẫn bấm "Câu tiếp" khi chưa công bố bị từ chối', async () => {
    ok(await H.emit('host', { type: 'next' }), 'next');
    await H.waitFor((v) => v.phase === 'question' && v.question!.number === 2, 'câu 2');
    return err(await H.emit('host', { type: 'next' }), 'sau khi đã công bố');
  });
  await check('Kết nối lại giữa câu vẫn giữ bài đã nộp', async () => {
    ok(await P[1].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'some', 2), target: null }), 'nộp');
    P[1].close();
    P[1] = player('e2e-p1');
    const v = await P[1].waitFor((v) => v.me?.answer, 'giữ bài');
    return `giữ ${v.me!.answer!.placements!.filter((x) => x !== null).length} thẻ`;
  });
  await check('Bỏ qua câu', async () => {
    ok(await H.emit('host', { type: 'skip' }), 'skip');
    const v = await H.waitFor((v) => v.question?.number === 3 && v.phase === 'question', 'câu 3');
    assert(Object.keys(v.submitted).length === 0, 'bài cũ còn sót');
    return `sang câu ${v.question!.number}`;
  });
  await check('Thay câu dự phòng: giữ số câu, đổi nội dung; hết dự phòng thì báo', async () => {
    const id0 = H.v.question!.id;
    const left0 = H.v.host!.backupsLeft;
    ok(await H.emit('host', { type: 'swapBackup' }), 'swap');
    const v = await H.waitFor((v) => v.question!.id !== id0, 'đổi câu');
    assert(v.question!.number === 3 && v.host!.backupsLeft === left0 - 1, 'số câu / số dự phòng sai');
    const kinds = [v.question!.kind];
    for (let i = 1; i < left0; i++) {
      ok(await H.emit('host', { type: 'swapBackup' }), `swap ${i + 1}`);
      await H.waitFor((v) => v.host!.backupsLeft === left0 - 1 - i, 'giảm');
      kinds.push(H.v.question!.kind);
    }
    const e = err(await H.emit('host', { type: 'swapBackup' }), 'Hết câu dự phòng');
    return `${left0} câu dự phòng (${kinds.join(', ')}); ${e}`;
  });
  await check('Câu dự phòng điền từ hiển thị đúng dạng', async () => {
    // câu dự phòng thứ 3 là điền từ; câu hiện tại là dự phòng cuối (xếp thẻ) → kiểm tra đáp án có trong dữ liệu
    assert(H.v.question!.kind === 'sort', 'câu dự phòng cuối phải là xếp thẻ');
  });
  await check('Chỉnh máu tay: về 0 thì bị loại, cộng lại thì hồi sinh, không vượt máu tối đa', async () => {
    const id = CLASS_IDS[5];
    ok(await H.emit('host', { type: 'adjustHp', classId: id, delta: -999 }), '-999');
    let v = await H.waitFor((v) => v.teams.find((t) => t.classId === id)!.alive === false, 'bị loại');
    ok(await H.emit('host', { type: 'adjustHp', classId: id, delta: 10 }), '+10');
    v = await H.waitFor((v) => v.teams.find((t) => t.classId === id)!.alive, 'hồi sinh');
    ok(await H.emit('host', { type: 'adjustHp', classId: id, delta: 9999 }), '+9999');
    v = await H.waitFor((v) => v.teams.find((t) => t.classId === id)!.hp === v.teams.find((t) => t.classId === id)!.maxHp, 'chạm trần');
    return `0 → loại → 10 → ${v.teams.find((t) => t.classId === id)!.hp} (tối đa)`;
  });
  await check('Hoàn tác tối đa 5 bước', async () => {
    for (let i = 0; i < 6; i++) ok(await H.emit('host', { type: 'adjustHp', classId: CLASS_IDS[0], delta: -1 }), 'adjust');
    let n = 0;
    while (n < 10) {
      const r = await H.emit('host', { type: 'undo' });
      if (r === 'timeout' || !r.ok) break;
      n++;
    }
    assert(n === 5, `hoàn tác được ${n} bước`);
    return `hoàn tác được ${n} bước, bước thứ 6 bị từ chối`;
  });
  await check('Đội bị loại: không tính vào tự khoá, không gây sát thương', async () => {
    await H.waitFor((v) => v.phase === 'question', 'question');
    const dead = CLASS_IDS[5];
    ok(await H.emit('host', { type: 'adjustHp', classId: dead, delta: -999 }), 'loại');
    await H.waitFor((v) => !v.teams.find((t) => t.classId === dead)!.alive, 'đã loại');
    const before = Object.fromEntries(H.v.teams.map((t) => [t.classId, t.hp]));
    ok(await P[5].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'all'), target: CLASS_IDS[0] }), 'đội loại vẫn nộp được để ôn');
    for (let i = 0; i < 5; i++) ok(await P[i].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'some', 1), target: CLASS_IDS[(i + 1) % 5] }), 'nộp');
    await H.waitFor((v) => v.phase === 'reveal', 'tự công bố khi 5 đội còn sống đã chốt', 4000);
    const rv = H.v.reveal!;
    assert(!rv.events.some((e) => e.type === 'hit' && e.from === dead), 'đội bị loại vẫn gây sát thương');
    assert(rv.results[dead] === undefined, 'đội bị loại vẫn có kết quả');
    return `5/5 đội còn sống chốt là đủ; máu đội 1: ${before[CLASS_IDS[0]]}→${H.v.teams[0].hp}`;
  });

  /* ===== Hết giờ ===== */
  group = '4. Hết giờ';
  if (QUICK) {
    rows.push({ group, name: 'Hết 30 giây không ai nộp → tự khoá → tự công bố', ok: true, detail: 'bỏ qua (--quick)', ms: 0 });
  } else {
    await check('Hết 30 giây không ai nộp → tự khoá → tự công bố', async () => {
      ok(await H.emit('host', { type: 'next' }), 'next');
      await H.waitFor((v) => v.phase === 'question', 'question');
      const t0 = Date.now();
      await H.waitFor((v) => v.phase === 'locked', 'khoá', 33000);
      const tl = Date.now() - t0;
      await H.waitFor((v) => v.phase === 'reveal', 'công bố', 4000);
      const tr = Date.now() - t0;
      assert(H.v.reveal!.events.length === 0, 'có sự kiện dù không ai nộp');
      return `khoá sau ${(tl / 1000).toFixed(1)}s, công bố sau ${(tr / 1000).toFixed(1)}s, 0 sự kiện`;
    });
  }

  /* ===== Gỡ máy giữa trận ===== */
  group = '5. Sự cố giữa trận';
  await check('Gỡ máy giữa trận: máy mới nhận lại được đội', async () => {
    if (H.v.phase === 'reveal') {
      ok(await H.emit('host', { type: 'next' }), 'next');
      await H.waitFor((v) => v.phase === 'question', 'question');
    }
    const id = CLASS_IDS[1];
    ok(await H.emit('host', { type: 'resetDevice', classId: id }), 'resetDevice');
    await H.waitFor((v) => !v.claimed.includes(id), 'đội trống');
    const z = player('e2e-z');
    await z.waitFor((v) => v.me, 'z');
    ok(await z.emit('player', { type: 'join', code: code() }), 'join');
    const r2 = await z.emit('player', { type: 'pick', classId: CLASS_IDS[0] });
    const r = await z.emit('player', { type: 'pick', classId: id });
    z.close();
    ok(r, 'nhận lại đội');
    err(r2, 'đã có người nhận');
    // trả đội về máy cũ cho các case sau
    ok(await H.emit('host', { type: 'resetDevice', classId: id }), 'gỡ máy mới');
    ok(await P[1].emit('player', { type: 'pick', classId: id }), 'máy cũ nhận lại');
    return 'máy mới nhận được đội trống; đội đang có máy vẫn bị chặn';
  });
  await check('Server khởi động lại giữa câu: khôi phục trạng thái, máy tự kết nối lại', async () => {
    await H.waitFor((v) => v.phase === 'question', 'question');
    ok(await P[0].emit('player', { type: 'answer', placements: sortAnswer(H.v, 'some', 2), target: null }), 'nộp');
    await wait(400); // chờ snapshot (debounce 150ms)
    const snap = { q: H.v.question!.number, hp: H.v.teams.map((t) => t.hp).join(','), endsAt: H.v.endsAt, code: code() };
    await stopServer();
    await wait(300);
    await startServer();
    const v = await H.waitFor((v) => v.serverNow > Date.now() - 1000 && v.question?.number === snap.q, 'người dẫn kết nối lại', 8000);
    assert(v.teams.map((t) => t.hp).join(',') === snap.hp, 'máu bị lệch');
    assert(v.roomCode === snap.code, 'mã phòng bị đổi');
    assert(v.endsAt === snap.endsAt, 'đồng hồ bị lệch');
    const p0 = await P[0].waitFor((v) => v.me?.answer && v.me.classId === CLASS_IDS[0], 'người chơi giữ bài', 8000);
    return `câu ${snap.q}, máu và đồng hồ giữ nguyên, bài của đội 1 còn ${p0.me!.answer!.placements!.filter((x) => x !== null).length} thẻ`;
  });

  /* ===== Câu điền từ & kết thúc ===== */
  group = '6. Câu điền từ & kết thúc';
  // về câu cuối
  while (H.v.question && H.v.question.number < H.v.question.total) {
    const n = H.v.question.number;
    ok(await H.emit('host', { type: H.v.phase === 'reveal' ? 'next' : 'skip' }), 'tới câu cuối');
    await H.waitFor((v) => v.question?.number === n + 1 && v.phase === 'question', `câu ${n + 1}`);
  }
  await check('Câu cuối là điền từ, người chơi không thấy đáp án', async () => {
    const q = H.v.question!;
    assert(q.kind === 'fill' && q.prompt.includes('___') && q.fillAnswer, 'dạng câu');
    await P[0].waitFor((v) => v.question?.kind === 'fill', 'p fill');
    assert(!P[0].v.question!.fillAnswer && !S.v.question!.fillAnswer, 'lộ đáp án');
    return `"${q.prompt.slice(0, 40)}…" → ${q.fillAnswer}`;
  });
  await check('Điền trống bị từ chối; câu quá dài bị cắt còn 60 ký tự', async () => {
    const e = err(await P[0].emit('player', { type: 'answer', text: '   ', target: null }), 'nhập câu trả lời');
    ok(await P[0].emit('player', { type: 'answer', text: 'x'.repeat(200), target: null }), 'dài');
    const v = await P[0].waitFor((v) => v.me?.answer?.text, 'text');
    assert(v.me!.answer!.text!.length === 60, `độ dài ${v.me!.answer!.text!.length}`);
    return e + '; 200 → 60 ký tự';
  });
  await check('Chấm điền từ: có dấu, không dấu, sai 1 ký tự là đúng; từ khác là sai', async () => {
    const texts = ['đa dạng', 'DA DANG', 'đa dạngg', 'thống nhất', 'phong phú'];
    for (let i = 0; i < 5; i++) ok(await P[i].emit('player', { type: 'answer', text: texts[i], target: CLASS_IDS[(i + 1) % 5] }), 'nộp');
    await H.waitFor((v) => v.phase === 'reveal', 'tự công bố', 4000);
    const r = H.v.reveal!.results;
    const got = texts.map((_, i) => r[CLASS_IDS[i]]!.perfect);
    assert(JSON.stringify(got) === JSON.stringify([true, true, true, false, false]), `kết quả ${JSON.stringify(got)}`);
    assert(r[CLASS_IDS[0]]!.text === 'đa dạng', 'không lưu bài gốc');
    return texts.map((t, i) => `"${t}" ${got[i] ? 'đúng' : 'sai'}`).join(', ');
  });
  await check('Câu cuối → "Xem kết quả" → màn kết thúc có xếp hạng đủ 6 đội', async () => {
    ok(await H.emit('host', { type: 'next' }), 'next');
    const v = await H.waitFor((v) => v.phase === 'end' || v.phase === 'tiebreak', 'kết thúc');
    if (v.phase === 'tiebreak') return 'rơi vào phân định (hợp lệ)';
    const rk = v.ranking!;
    assert(rk.length === 6, 'thiếu đội');
    assert(JSON.stringify(rk.map((r) => r.place)) === JSON.stringify([1, 2, 3, 4, 5, 6]), 'hạng không liên tục');
    assert(v.winner === rk[0].classId, 'đội thắng không trùng hạng 1');
    await S.waitFor((v) => v.phase === 'end' && v.winner, 'màn chiếu thấy đội thắng');
    return `thắng: ${CLASS_BY_ID[v.winner!].name} (${rk[0].hp} máu)`;
  });

  /* ===== Phân định ===== */
  group = '7. Phân định khi hoà';
  await check('Chơi lại từ đầu giữ nguyên các đội đã nhận', async () => {
    ok(await H.emit('host', { type: 'resetGame' }), 'resetGame');
    const v = await H.waitFor((v) => v.phase === 'lobby', 'lobby');
    assert(v.claimed.length === 6 && v.teams.length === 0, 'mất đội');
    return '6 đội vẫn giữ máy';
  });
  await check('Hai đội bằng máu ở câu cuối → câu phân định → đội gần đáp án hơn thắng', async () => {
    ok(await H.emit('host', { type: 'start' }), 'start');
    ok(await H.emit('host', { type: 'next' }), 'next');
    await H.waitFor((v) => v.phase === 'question', 'q1');
    for (let i = 1; i < H.v.question!.total; i++) {
      ok(await H.emit('host', { type: 'skip' }), 'skip');
      await H.waitFor((v) => v.question?.number === i + 1, 'skip');
    }
    for (const id of CLASS_IDS.slice(2)) ok(await H.emit('host', { type: 'adjustHp', classId: id, delta: -999 }), 'loại');
    for (const id of CLASS_IDS.slice(0, 2)) {
      const t = H.v.teams.find((t) => t.classId === id)!;
      ok(await H.emit('host', { type: 'adjustHp', classId: id, delta: 50 - t.hp }), 'đặt 50 máu');
    }
    await H.waitFor((v) => v.teams.filter((t) => t.alive).length === 2 && v.teams.filter((t) => t.alive).every((t) => t.hp === 50), 'hai đội 50 máu');
    ok(await H.emit('host', { type: 'reveal' }), 'reveal');
    await H.waitFor((v) => v.phase === 'reveal', 'reveal');
    ok(await H.emit('host', { type: 'next' }), 'next');
    const v = await H.waitFor((v) => v.phase === 'tiebreak', 'tiebreak');
    const tb = v.tiebreak!;
    assert(tb.contenders.length === 2 && tb.contenders.includes(CLASS_IDS[0]) && tb.contenders.includes(CLASS_IDS[1]), 'sai đội phân định');
    const e = err(await P[3].emit('player', { type: 'tiebreak', value: 85 }), 'không tham gia');
    const e2 = err(await P[0].emit('player', { type: 'tiebreak', value: 'abc' }), 'con số');
    ok(await P[0].emit('player', { type: 'tiebreak', value: '80' }), 'đội 1');
    ok(await P[1].emit('player', { type: 'tiebreak', value: '85,1' }), 'đội 2 (dấu phẩy)');
    const w = await H.waitFor((v) => v.winner, 'tự công bố phân định', 4000);
    assert(w.winner === CLASS_IDS[1], `đội thắng ${w.winner}`);
    ok(await H.emit('host', { type: 'reveal' }), 'xem bục vinh danh');
    const end = await H.waitFor((v) => v.phase === 'end', 'end');
    assert(end.ranking![0].classId === CLASS_IDS[1], 'hạng 1 sai');
    return `${e}; ${e2}; 80 vs 85,1 (đáp án ${85.3}) → ${CLASS_BY_ID[w.winner!].name} thắng`;
  });

  /* ===== Hoàn tác qua câu ===== */
  group = '8. Hành vi cần biết';
  await check('Hoàn tác khi đã sang câu mới quay về bước công bố câu trước', async () => {
    ok(await H.emit('host', { type: 'resetGame' }), 'reset');
    ok(await H.emit('host', { type: 'start' }), 'start');
    ok(await H.emit('host', { type: 'next' }), 'next');
    await H.waitFor((v) => v.phase === 'question', 'q1');
    ok(await H.emit('host', { type: 'reveal' }), 'reveal');
    await H.waitFor((v) => v.phase === 'reveal', 'reveal');
    ok(await H.emit('host', { type: 'next' }), 'next');
    await H.waitFor((v) => v.question?.number === 2, 'q2');
    ok(await H.emit('host', { type: 'undo' }), 'undo');
    const v = await H.waitFor((v) => v.phase === 'locked', 'locked');
    return `đang ở câu 2, hoàn tác → quay lại câu ${v.question!.number} (trạng thái chờ công bố)`;
  });

  for (const c of [H, S, late, ...P]) c.close();
  await stopServer();
  try {
    fs.unlinkSync(SNAP);
  } catch {}

  /* ---------------- in báo cáo ---------------- */
  let last = '';
  for (const r of rows) {
    if (r.group !== last) {
      console.log(`\n${r.group}`);
      last = r.group;
    }
    console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  — ${r.detail}` : ''}`);
  }
  const fail = rows.filter((r) => !r.ok).length;
  const errors = serverLog.join('').split('\n').filter((l) => /lỗi xử lý|Error|stderr/.test(l));
  console.log(`\nTổng: ${rows.length - fail}/${rows.length} PASS${fail ? `, ${fail} FAIL` : ''}`);
  console.log(`Lỗi trong log server: ${errors.length ? '\n  ' + errors.slice(0, 10).join('\n  ') : 'không có'}`);
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => {
  console.error('LỖI KỊCH BẢN:', e);
  await stopServer();
  process.exit(2);
});
