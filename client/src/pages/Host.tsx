import { Check, Clock, FastForward, KeyRound, Pause, Play as PlayIcon, RefreshCw, Replace, RotateCcw, Smartphone, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { CLASSES, CLASS_BY_ID } from '../../../shared/classes';
import type { Ack, ClientView } from '../../../shared/types';
import { Brand, ClassIcon, ConnectionPill, HpBar, Panel } from '../components/ui';
import { CLASS_STYLE } from '../lib/classStyle';
import { BucketChip, PromptText } from '../components/question';
import { useCountdown, useGame } from '../lib/game';

const KEY_STORE = 'mln131-host-key';

function initialKey(): string {
  const fromUrl = new URLSearchParams(window.location.search).get('key');
  if (fromUrl) {
    try {
      sessionStorage.setItem(KEY_STORE, fromUrl);
    } catch {
      /* bỏ qua */
    }
    return fromUrl;
  }
  try {
    return sessionStorage.getItem(KEY_STORE) ?? '';
  } catch {
    return '';
  }
}

export default function Host() {
  const [key, setKey] = useState(initialKey);
  const { view, status, offset, send } = useGame('host', key || undefined);

  if (!key || status === 'denied') {
    return (
      <KeyForm
        denied={!!key && status === 'denied'}
        onSubmit={(k) => {
          try {
            sessionStorage.setItem(KEY_STORE, k);
          } catch {
            /* bỏ qua */
          }
          setKey(k);
        }}
      />
    );
  }
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-4 p-4">
      <ConnectionPill status={status} />
      {!view ? <div className="grid flex-1 place-items-center text-muted">Đang kết nối…</div> : <HostBody view={view} offset={offset} send={(p) => send('host', p)} />}
    </div>
  );
}

function KeyForm({ denied, onSubmit }: { denied: boolean; onSubmit: (k: string) => void }) {
  const [k, setK] = useState('');
  return (
    <form
      className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-4 p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (k.trim()) onSubmit(k.trim());
      }}
    >
      <Brand />
      <label className="flex flex-col gap-2">
        <span className="flex items-center gap-2 font-semibold">
          <KeyRound size={18} /> Mã người dẫn
        </span>
        <input
          className="h-12 rounded-xl border border-line-strong bg-surface px-4 outline-none focus:border-gold"
          type="password"
          value={k}
          onChange={(e) => setK(e.target.value)}
          autoFocus
        />
      </label>
      {denied && (
        <p role="alert" className="text-bad">
          Sai mã người dẫn.
        </p>
      )}
      <button className="press h-12 rounded-xl bg-gold font-bold text-on-gold" type="submit">
        Vào bảng điều khiển
      </button>
    </form>
  );
}

function HostBody({ view, offset, send }: { view: ClientView; offset: number; send: (p: unknown) => Promise<Ack> }) {
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (p: unknown, okText?: string) => {
    setBusy(true);
    const r = await send(p);
    setBusy(false);
    setMsg(r.ok ? (okText ? { text: okText, bad: false } : null) : { text: r.error ?? 'Lỗi', bad: true });
  };
  const ms = useCountdown(view.endsAt, offset, view.paused ? view.remainingMs : null);
  const q = view.question;
  const h = view.host!;

  const primary = primaryAction(view);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Brand compact />
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line px-3 py-1 text-sm">
          <span className="text-muted">Mã phòng</span>
          <span className="tabular font-display text-lg font-bold text-gold">{view.roomCode}</span>
        </div>
      </div>

      {/* Hành động chính */}
      <Panel className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between text-sm text-muted">
          <span>
            Pha: <b className="text-fg">{PHASE_LABEL[view.phase]}</b>
            {q && ` · Câu ${q.number}/${q.total}`}
          </span>
          {(view.phase === 'question' || view.phase === 'tiebreak') && (
            <span className="tabular flex items-center gap-1 font-display text-lg font-bold text-fg">
              <Clock size={16} /> {view.paused ? 'Tạm dừng' : `${Math.ceil(ms / 1000)}s`}
            </span>
          )}
        </div>
        {primary ? (
          <button
            disabled={busy || primary.disabled}
            onClick={() => void act(primary.action)}
            className="press h-16 rounded-2xl bg-gold font-display text-2xl font-bold text-on-gold"
          >
            {primary.label}
          </button>
        ) : (
          <div className="rounded-2xl bg-surface-2 p-4 text-center text-muted">Trận đã kết thúc.</div>
        )}
        {primary?.hint && <p className="text-center text-sm text-muted">{primary.hint}</p>}

        {(view.phase === 'question' || view.phase === 'locked') && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SmallBtn icon={view.paused ? <PlayIcon size={16} /> : <Pause size={16} />} disabled={busy || view.phase !== 'question'} onClick={() => act({ type: 'pause' })}>
              {view.paused ? 'Tiếp tục' : 'Tạm dừng'}
            </SmallBtn>
            <SmallBtn icon={<Clock size={16} />} disabled={busy} onClick={() => act({ type: 'extend', seconds: 15 }, 'Đã cộng 15 giây')}>
              +15 giây
            </SmallBtn>
            <SmallBtn
              icon={<Replace size={16} />}
              disabled={busy || h.backupsLeft === 0}
              onClick={() => confirm('Thay câu này bằng câu dự phòng? Bài đã nộp sẽ bị xoá.') && act({ type: 'swapBackup' }, 'Đã thay câu dự phòng')}
            >
              Câu dự phòng ({h.backupsLeft})
            </SmallBtn>
            <SmallBtn icon={<FastForward size={16} />} disabled={busy} onClick={() => confirm('Bỏ qua câu này, không tính điểm?') && act({ type: 'skip' })}>
              Bỏ qua câu
            </SmallBtn>
          </div>
        )}
        {h.canUndo && (
          <SmallBtn
            icon={<Undo2 size={16} />}
            disabled={busy}
            onClick={() => confirm('Hoàn tác thao tác gần nhất (công bố đáp án hoặc chỉnh máu)?') && act({ type: 'undo' }, 'Đã hoàn tác')}
          >
            Hoàn tác bước vừa rồi
          </SmallBtn>
        )}
        {msg && (
          <p role="status" className={msg.bad ? 'text-bad' : 'text-good'}>
            {msg.text}
          </p>
        )}
      </Panel>

      {/* Câu hỏi + đáp án (chỉ người dẫn thấy trước) */}
      {q && (
        <Panel className="flex flex-col gap-2 p-4">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">
            Vòng {q.round} · {q.roundTitle}
          </div>
          <div className="font-semibold leading-snug">
            <PromptText prompt={q.prompt} answer={q.fillAnswer} />
          </div>
          {q.kind === 'sort' ? (
            q.items.map((item, i) => {
              const b = q.solution?.[i] ?? 0;
              return (
                <div key={i} className="flex flex-col gap-1 border-t border-line pt-2 text-sm leading-snug">
                  <span className="text-muted">
                    <b className="tabular text-faint">{i + 1}.</b> {item}
                  </span>
                  <span>
                    <BucketChip index={b} label={q.buckets[b]} size="sm" />
                  </span>
                </div>
              );
            })
          ) : (
            <p className="text-sm leading-snug text-good">
              <Check size={16} className="mr-1 inline align-[-3px]" />
              Đáp án: <b>{q.fillAnswer}</b> <span className="text-muted">(gõ không dấu hoặc sai 1 ký tự vẫn tính)</span>
            </p>
          )}
          {view.reveal && <p className="mt-1 border-t border-line pt-2 text-sm text-muted">{view.reveal.explain}</p>}
        </Panel>
      )}

      {view.tiebreak && (
        <Panel className="p-4 text-sm">
          <div className="font-semibold">{view.tiebreak.prompt}</div>
          <div className="text-muted">
            Đã nộp: {view.tiebreak.submitted.length}/{view.tiebreak.contenders.length}
          </div>
        </Panel>
      )}

      {/* Các đội */}
      <Panel className="flex flex-col gap-1 p-2">
        <div className="px-2 pt-1 text-sm font-semibold text-muted">Các đội</div>
        {CLASSES.map((c) => {
          const team = view.teams.find((t) => t.classId === c.id);
          const claimed = view.claimed.includes(c.id);
          const online = view.connected.includes(c.id);
          if (!claimed && !team) return null;
          return (
            <div key={c.id} className="flex flex-col gap-2 rounded-xl p-2">
              <div className="flex items-center gap-3">
                <ClassIcon id={c.id} size={34} dim={team ? !team.alive : false} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="truncate" title={CLASS_BY_ID[c.id].name}>
                      <span className="sm:hidden">{CLASS_STYLE[c.id].short}</span>
                      <span className="hidden sm:inline">{CLASS_BY_ID[c.id].name}</span>
                    </span>
                    <Smartphone
                      size={13}
                      className="shrink-0"
                      style={{ color: online ? 'var(--color-good)' : 'var(--color-bad)' }}
                      aria-label={online ? 'Đang kết nối' : 'Mất kết nối'}
                    />
                    {view.phase === 'question' && view.submitted.includes(c.id) && <Check size={14} className="shrink-0 text-good" aria-label="Đã chốt" />}
                  </div>
                  {team && (
                    <div className="tabular text-sm">
                      <b>{team.alive ? team.hp : 'Bị loại'}</b>
                      <span className="text-faint">/{team.maxHp} máu</span>
                    </div>
                  )}
                </div>
                <button
                  disabled={busy}
                  onClick={() => confirm(`Gỡ điện thoại khỏi đội ${c.name}? Máy khác vào /play, nhập mã phòng rồi chọn "Nhận lại đội" (giữa trận vẫn được).`) && act({ type: 'resetDevice', classId: c.id }, 'Đã gỡ thiết bị')}
                  className="press flex h-11 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-xs text-muted"
                  aria-label={`Gỡ thiết bị của ${c.name}`}
                >
                  <Smartphone size={14} /> Gỡ máy
                </button>
              </div>
              {team && (
                <div className="flex items-center gap-2 pl-[46px]">
                  <div className="min-w-0 flex-1">
                    <HpBar hp={team.hp} max={team.maxHp} color={CLASS_STYLE[c.id].color} height={6} ghost={false} />
                  </div>
                  {[-10, -5, 5, 10].map((d) => (
                    <button
                      key={d}
                      disabled={busy}
                      onClick={() => act({ type: 'adjustHp', classId: c.id, delta: d })}
                      className="press tabular h-11 w-11 shrink-0 rounded-lg border border-line text-xs font-semibold"
                      style={{ color: d < 0 ? 'var(--color-bad)' : 'var(--color-good)' }}
                      aria-label={`${d > 0 ? 'Cộng' : 'Trừ'} ${Math.abs(d)} máu cho ${c.name}`}
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {view.claimed.length === 0 && view.teams.length === 0 && <p className="p-3 text-sm text-muted">Chưa có đội nào vào phòng.</p>}
      </Panel>

      {/* Quản trị */}
      <div className="grid grid-cols-2 gap-2 pb-6">
        <SmallBtn icon={<RefreshCw size={16} />} disabled={busy} onClick={() => confirm('Đổi mã phòng? Máy đã vào phòng vẫn giữ nguyên.') && act({ type: 'newCode' })}>
          Đổi mã phòng
        </SmallBtn>
        <SmallBtn
          icon={<RotateCcw size={16} />}
          disabled={busy}
          danger
          onClick={() => confirm('Chơi lại từ đầu? Máu và tiến độ sẽ bị xoá, các đội vẫn giữ nguyên.') && act({ type: 'resetGame' }, 'Đã đặt lại trận')}
        >
          Chơi lại từ đầu
        </SmallBtn>
      </div>
    </>
  );
}

const PHASE_LABEL: Record<ClientView['phase'], string> = {
  lobby: 'Sảnh chờ',
  intro: 'Giới thiệu đội',
  question: 'Đang trả lời',
  locked: 'Hết giờ',
  reveal: 'Đã công bố',
  tiebreak: 'Câu phân định',
  end: 'Kết thúc',
};

function primaryAction(v: ClientView): { label: string; action: unknown; hint?: string; disabled?: boolean } | null {
  switch (v.phase) {
    case 'lobby': {
      const n = v.claimed.length;
      return { label: `Bắt đầu (${n} đội)`, action: { type: 'start' }, disabled: n < 2, hint: n < 2 ? 'Cần ít nhất 2 đội.' : 'Màn chiếu sẽ giới thiệu các đội.' };
    }
    case 'intro':
      return { label: 'Vào câu 1', action: { type: 'next' } };
    case 'question': {
      const alive = v.teams.filter((t) => t.alive).length;
      const done = v.submitted.filter((id) => v.teams.find((t) => t.classId === id)?.alive).length;
      return { label: 'Công bố ngay', action: { type: 'reveal' }, hint: `${done}/${alive} đội đã chốt. Hết giờ hoặc đủ đội chốt thì máy tự công bố.` };
    }
    case 'locked':
      return { label: 'Công bố đáp án', action: { type: 'reveal' }, hint: 'Máy sẽ tự công bố trong giây lát. Nếu vừa hoàn tác thì bấm để công bố lại.' };
    case 'reveal': {
      const last = v.question && v.question.number >= v.question.total;
      const alive = v.teams.filter((t) => t.alive).length;
      const over = last || alive <= 1;
      return {
        label: over ? 'Xem kết quả' : `Câu ${(v.question?.number ?? 0) + 1}`,
        action: { type: 'next' },
        hint: 'Chờ màn chiếu diễn xong đòn đánh và thẻ kiến thức rồi bấm.',
      };
    }
    case 'tiebreak':
      return v.tiebreak?.answer !== undefined
        ? { label: 'Xem bục vinh danh', action: { type: 'reveal' } }
        : { label: 'Công bố phân định', action: { type: 'reveal' } };
    case 'end':
      return null;
  }
}

function SmallBtn({
  icon,
  children,
  onClick,
  disabled,
  danger,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick: () => unknown;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      disabled={disabled}
      onClick={() => void onClick()}
      className="press flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-semibold"
      style={{ color: danger ? 'var(--color-bad)' : undefined }}
    >
      {icon}
      {children}
    </button>
  );
}
