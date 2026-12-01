import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientView, Role } from '../../../shared/types';

const TOKEN_KEY = 'mln131-token';

/** Token cố định theo trình duyệt để mở lại trang vẫn vào đúng đội. */
export function playerToken(): string {
  try {
    let t = localStorage.getItem(TOKEN_KEY);
    if (!t) {
      t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch {
    // Trình duyệt chặn localStorage: dùng token trong phiên.
    const w = window as unknown as { __mlnToken?: string };
    w.__mlnToken ??= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return w.__mlnToken;
  }
}

export type Status = 'connecting' | 'online' | 'offline' | 'denied';

export function useGame(role: Role, key?: string) {
  const [view, setView] = useState<ClientView | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [offset, setOffset] = useState(0);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (role === 'host' && !key) {
      setStatus('denied');
      return;
    }
    const auth: Record<string, string> = { role };
    if (role === 'host' && key) auth.key = key;
    if (role === 'player') auth.token = playerToken();
    const socket = io({ auth, reconnectionDelayMax: 2000 });
    socketRef.current = socket;
    socket.on('connect', () => setStatus('online'));
    socket.on('disconnect', () => setStatus((s) => (s === 'denied' ? s : 'offline')));
    socket.on('auth_error', () => setStatus('denied'));
    socket.on('view', (v: ClientView) => {
      setOffset(v.serverNow - Date.now());
      setView(v);
    });
    return () => {
      socket.close();
    };
  }, [role, key]);

  const send = useCallback(
    (channel: 'player' | 'host', payload: unknown) =>
      new Promise<Ack>((resolve) => {
        const s = socketRef.current;
        if (!s || !s.connected) return resolve({ ok: false, error: 'Mất kết nối, đang thử lại…' });
        const timer = setTimeout(() => resolve({ ok: false, error: 'Máy chủ không phản hồi' }), 5000);
        s.emit(channel, payload, (r: Ack) => {
          clearTimeout(timer);
          resolve(r);
        });
      }),
    [],
  );

  return { view, status, offset, send };
}

/** Số giây còn lại, cập nhật 4 lần/giây, đã bù lệch đồng hồ với máy chủ. */
export function useCountdown(endsAt: number | null, offset: number, frozenMs: number | null = null) {
  const calc = useCallback(() => {
    if (frozenMs !== null) return frozenMs;
    if (!endsAt) return 0;
    return Math.max(0, endsAt - (Date.now() + offset));
  }, [endsAt, offset, frozenMs]);
  const [ms, setMs] = useState(calc);
  useEffect(() => {
    setMs(calc());
    if (!endsAt || frozenMs !== null) return;
    const id = setInterval(() => setMs(calc()), 250);
    return () => clearInterval(id);
  }, [calc, endsAt, frozenMs]);
  return ms;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
