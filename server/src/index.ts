import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { Ack, Role } from '../../shared/types';
import { Room, type HostAction, type PlayerAction } from './game/room';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const PORT = Number(process.env.PORT) || 3001;
const HOST_KEY = process.env.HOST_KEY || 'mln131';
const SNAPSHOT = process.env.SNAPSHOT_FILE ?? path.join(root, 'server/.data/state.json');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true } });

let broadcastQueued = false;
const room = new Room(() => {
  // Gộp nhiều thay đổi trong cùng một tick thành một lần gửi.
  if (broadcastQueued) return;
  broadcastQueued = true;
  queueMicrotask(() => {
    broadcastQueued = false;
    for (const socket of io.sockets.sockets.values()) {
      socket.emit('view', room.view(socket.data.role, socket.data.token));
    }
  });
}, SNAPSHOT || null);

io.on('connection', (socket) => {
  const auth = socket.handshake.auth as { role?: Role; key?: string; token?: string };
  const role: Role = auth.role === 'host' || auth.role === 'screen' ? auth.role : 'player';
  if (role === 'host' && auth.key !== HOST_KEY) {
    socket.emit('auth_error', 'Sai mã người dẫn');
    socket.disconnect(true);
    return;
  }
  const token = role === 'player' ? String(auth.token || '').slice(0, 64) : null;
  if (role === 'player' && !token) {
    socket.disconnect(true);
    return;
  }
  socket.data.role = role;
  socket.data.token = token;
  if (token) room.connect(token);
  socket.emit('view', room.view(role, token));

  const safe = (fn: () => Ack, ack?: (r: Ack) => void) => {
    try {
      const r = fn();
      if (typeof ack === 'function') ack(r);
    } catch (e) {
      console.error('[socket] lỗi xử lý', e);
      if (typeof ack === 'function') ack({ ok: false, error: 'Lỗi máy chủ' });
    }
  };

  const invalid: Ack = { ok: false, error: 'Yêu cầu không hợp lệ' };
  const isAction = (a: unknown): a is { type: string } => !!a && typeof a === 'object' && typeof (a as { type?: unknown }).type === 'string';

  socket.on('player', (a: PlayerAction, ack?: (r: Ack) => void) => {
    if (role !== 'player' || !token) return;
    if (!isAction(a)) return void (typeof ack === 'function' && ack(invalid));
    safe(() => room.player(token, a), ack);
  });

  socket.on('host', (a: HostAction, ack?: (r: Ack) => void) => {
    if (role !== 'host') return;
    if (!isAction(a)) return void (typeof ack === 'function' && ack(invalid));
    safe(() => {
      const r = room.host(a);
      console.log(`[host] ${a.type} → ${r.ok ? 'ok' : r.error}`);
      return r;
    }, ack);
  });

  socket.on('disconnect', () => {
    if (token) room.disconnect(token);
  });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, phase: room.phase });
});

const dist = path.join(root, 'client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

server.listen(PORT, () => {
  console.log(`[server] http://localhost:${PORT}  (mã phòng ${room.roomCode}, mã người dẫn ${HOST_KEY === 'mln131' ? 'mặc định' : 'từ HOST_KEY'})`);
});
