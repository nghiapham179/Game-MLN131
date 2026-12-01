import { Check, Crosshair, Crown, Heart, Lock, Shield, Skull, Sparkles, Swords, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CLASSES, CLASS_BY_ID } from '../../../shared/classes';
import { GAME_CONFIG } from '../../../shared/config';
import type { Ack, ClassId, ClientView } from '../../../shared/types';
import { ClassIcon, ClassName, ConnectionPill, HpBar, Panel, TimerRing } from '../components/ui';
import { CLASS_STYLE } from '../lib/classStyle';
import { LETTERS, useCountdown, useGame } from '../lib/game';

type Send = (payload: unknown) => Promise<Ack>;

export default function Play() {
  const { view, status, offset, send } = useGame('player');
  const sendPlayer: Send = (p) => send('player', p);

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <ConnectionPill status={status} />
      {!view ? (
        <div className="grid flex-1 place-items-center text-muted">Đang kết nối…</div>
      ) : (
        <PlayBody view={view} offset={offset} send={sendPlayer} />
      )}
    </div>
  );
}

function PlayBody({ view, offset, send }: { view: ClientView; offset: number; send: Send }) {
  const me = view.me!;
  if (!me.joined) return <JoinRoom send={send} />;
  if (!me.classId) {
    if (view.phase === 'lobby') return <PickClass view={view} send={send} />;
    return <Spectator text="Trận đã bắt đầu. Bạn đang xem với tư cách khán giả." />;
  }
  const team = view.teams.find((t) => t.classId === me.classId);
  return (
    <>
      <MyHeader view={view} classId={me.classId} />
      {view.phase === 'lobby' && <MyClass classId={me.classId} send={send} canChange />}
      {view.phase === 'intro' && <MyClass classId={me.classId} send={send} />}
      {(view.phase === 'question' || view.phase === 'locked') && (
        <AnswerForm key={view.question?.id} view={view} offset={offset} send={send} alive={team?.alive ?? false} />
      )}
      {view.phase === 'reveal' && <MyResult view={view} classId={me.classId} />}
      {view.phase === 'tiebreak' && <TiebreakForm view={view} offset={offset} send={send} />}
      {view.phase === 'end' && <MyEnd view={view} classId={me.classId} />}
    </>
  );
}

function useAction(send: Send) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (p: unknown) => {
    setBusy(true);
    setError(null);
    const r = await send(p);
    setBusy(false);
    if (!r.ok) setError(r.error ?? 'Có lỗi xảy ra');
    return r;
  };
  return { busy, error, run, setError };
}

/* ---------- Vào phòng ---------- */

function JoinRoom({ send }: { send: Send }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction(send);
  return (
    <form
      className="flex flex-1 flex-col justify-center gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void run({ type: 'join', code });
      }}
    >
      <div className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" width={44} height={44} />
        <div>
          <h1 className="font-display text-2xl font-bold">Đấu trường Dân tộc</h1>
          <p className="text-muted">MLN131 · Dân tộc trong thời kỳ quá độ</p>
        </div>
      </div>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">Mã phòng</span>
        <input
          className="tabular h-16 rounded-2xl border border-line-strong bg-surface text-center font-display text-4xl font-bold tracking-[0.3em] text-gold outline-none focus:border-gold"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]*"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="____"
          aria-label="Mã phòng"
          aria-describedby="code-help"
          autoFocus
        />
        <span id="code-help" className="text-sm text-muted">
          Mã 4 số hiện trên màn chiếu.
        </span>
      </label>
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
      <button type="submit" disabled={code.length !== 4 || busy} className="press h-14 rounded-2xl bg-gold font-display text-xl font-bold text-on-gold">
        {busy ? 'Đang vào…' : 'Vào phòng'}
      </button>
    </form>
  );
}

/* ---------- Chọn class ---------- */

function PickClass({ view, send }: { view: ClientView; send: Send }) {
  const { busy, error, run } = useAction(send);
  return (
    <div className="flex flex-col gap-4 py-2">
      <div>
        <h1 className="font-display text-2xl font-bold">Chọn đội của bạn</h1>
        <p className="text-muted">Mỗi đội là một khái niệm trong bài, có máu và kỹ năng riêng. Ai chọn trước được trước.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-bad/15 p-3 text-bad">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {CLASSES.map((c, i) => {
          const taken = view.claimed.includes(c.id);
          return (
            <button
              key={c.id}
              disabled={taken || busy}
              onClick={() => void run({ type: 'pick', classId: c.id })}
              className="press rise flex flex-col gap-2 rounded-2xl border bg-surface p-4 text-left"
              style={{ animationDelay: `${i * 50}ms`, borderColor: taken ? 'var(--color-line)' : `${CLASS_STYLE[c.id].color}88` }}
            >
              <div className="flex items-center gap-3">
                <ClassIcon id={c.id} size={44} dim={taken} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg font-bold" style={{ color: taken ? undefined : CLASS_STYLE[c.id].color }}>
                    {c.name}
                  </div>
                  <div className="text-sm text-muted">
                    {c.role} · {c.hp} máu · sát thương ×{c.dmgMult}
                  </div>
                </div>
                {taken && <span className="rounded-full bg-black/30 px-2.5 py-1 text-xs font-semibold text-faint">Đã có đội</span>}
              </div>
              <div className="text-sm">
                <span className="font-semibold text-gold">{c.passive.name}: </span>
                <span className="text-muted">{c.passive.desc}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Đầu trang khi đã có đội ---------- */

function MyHeader({ view, classId }: { view: ClientView; classId: ClassId }) {
  const team = view.teams.find((t) => t.classId === classId);
  const def = CLASS_BY_ID[classId];
  const st = CLASS_STYLE[classId];
  return (
    <div className="sticky top-0 z-10 -mx-4 mb-3 border-b border-line bg-bg/95 px-4 pb-3 pt-1 backdrop-blur">
      <div className="flex items-center gap-3">
        <ClassIcon id={classId} size={40} dim={team ? !team.alive : false} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-display text-lg font-bold" style={{ color: st.color }}>
              Đội {def.name}
            </span>
            {team && (
              <span className="tabular font-display font-bold">
                {team.alive ? team.hp : 'Bị loại'}
                {team.alive && <span className="text-sm text-faint">/{team.maxHp}</span>}
              </span>
            )}
          </div>
          {team ? <HpBar hp={team.hp} max={team.maxHp} color={st.color} height={8} ghost={false} /> : <div className="text-sm text-muted">Chờ người dẫn bắt đầu</div>}
        </div>
      </div>
    </div>
  );
}

function MyClass({ classId, send, canChange = false }: { classId: ClassId; send: Send; canChange?: boolean }) {
  const c = CLASS_BY_ID[classId];
  const { busy, run } = useAction(send);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Panel className="flex flex-col gap-3 p-5" style={{ borderColor: `${CLASS_STYLE[classId].color}66` }}>
        <div className="text-sm text-muted">{c.concept}</div>
        <p className="text-lg leading-snug">{c.definition}</p>
        <div className="rounded-xl bg-black/25 p-3">
          <div className="font-semibold text-gold">Nội tại: {c.passive.name}</div>
          <div className="text-muted">{c.passive.desc}</div>
        </div>
      </Panel>
      <Panel className="p-4 text-sm leading-relaxed text-muted">
        <div className="mb-1 font-semibold text-fg">Cách chơi</div>
        Mỗi câu có 30 giây. Chọn <b className="text-fg">tất cả</b> đáp án đúng và chọn đội muốn tấn công. Mỗi đáp án đúng gây sát thương, mỗi đáp án sai tự
        mất máu. Trả lời đủ và không sai câu nào thì được hồi máu.
      </Panel>
      <div className="mt-auto flex flex-col items-center gap-3 py-4 text-center">
        <span className="pulse-ring h-3 w-3 rounded-full bg-gold" />
        <p className="text-muted">Nhìn lên màn chiếu, chờ người dẫn bắt đầu…</p>
        {canChange && (
          <button
            className="press min-h-11 rounded-xl border border-line px-4 py-2 text-sm text-muted"
            disabled={busy}
            onClick={() => void run({ type: 'release' })}
          >
            Đổi đội khác
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Trả lời ---------- */

function AnswerForm({ view, offset, send, alive }: { view: ClientView; offset: number; send: Send; alive: boolean }) {
  const q = view.question!;
  const me = view.me!;
  const locked = view.phase === 'locked';
  const ms = useCountdown(view.endsAt, offset, view.paused ? view.remainingMs : null);
  const [choices, setChoices] = useState<number[]>(me.answer?.choices ?? []);
  const [target, setTarget] = useState<ClassId | null>(me.answer?.target ?? null);
  const { busy, error, run } = useAction(send);
  const submitted = me.answer;
  const dirty =
    !submitted ||
    submitted.target !== target ||
    submitted.choices.length !== choices.length ||
    submitted.choices.some((c) => !choices.includes(c));

  const foes = view.teams.filter((t) => t.alive && t.classId !== me.classId);
  const toggle = (i: number) => setChoices((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">
            Câu {q.number}/{q.total} · Vòng {q.round}
          </div>
          <h2 className="mt-1 text-lg font-bold leading-snug">{q.prompt}</h2>
          <div className="mt-1 text-sm text-muted">
            Có {q.correctCount} đáp án đúng · đúng gây {q.hit} · sai tự mất {q.wrong}
          </div>
        </div>
        <TimerRing ms={locked ? 0 : ms} total={GAME_CONFIG.answerSeconds * 1000} size={60} paused={view.paused} />
      </div>

      {!alive && (
        <div className="flex items-center gap-2 rounded-xl bg-black/30 p-3 text-sm text-muted">
          <Skull size={18} /> Đội bạn đã bị loại. Vẫn trả lời để ôn bài, nhưng không tính điểm.
        </div>
      )}

      <div className="flex flex-col gap-2.5" role="group" aria-label="Các đáp án">
        {q.options.map((opt, i) => {
          const on = choices.includes(i);
          return (
            <button
              key={i}
              disabled={locked}
              aria-pressed={on}
              onClick={() => toggle(i)}
              className="press flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-3 text-left"
              style={{
                borderColor: on ? 'var(--color-gold)' : 'var(--color-line-strong)',
                background: on ? 'rgb(245 184 61 / 0.14)' : 'var(--color-surface)',
              }}
            >
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg font-display font-bold transition-[background-color,color] duration-150"
                style={{ background: on ? 'var(--color-gold)' : 'rgb(0 0 0 / 0.3)', color: on ? 'var(--color-on-gold)' : 'var(--color-gold)' }}
              >
                {on ? <Check size={20} strokeWidth={3} /> : LETTERS[i]}
              </span>
              <span className="flex-1 leading-snug">{opt}</span>
            </button>
          );
        })}
      </div>

      {alive && (
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Crosshair size={16} className="text-gold" /> Tấn công đội
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={locked}
              onClick={() => setTarget(null)}
              aria-pressed={target === null}
              className="press col-span-2 rounded-xl border px-3 py-2.5 text-sm"
              style={{
                borderColor: target === null ? 'var(--color-gold)' : 'var(--color-line)',
                background: target === null ? 'rgb(245 184 61 / 0.12)' : 'transparent',
              }}
            >
              Tự động: đánh đội nhiều máu nhất
            </button>
            {foes.map((t) => {
              const on = target === t.classId;
              const st = CLASS_STYLE[t.classId];
              return (
                <button
                  key={t.classId}
                  disabled={locked}
                  onClick={() => setTarget(t.classId)}
                  aria-pressed={on}
                  className="press flex items-center gap-2 rounded-xl border p-2 text-left"
                  style={{ borderColor: on ? st.color : 'var(--color-line)', background: on ? st.soft : 'var(--color-surface)' }}
                >
                  <ClassIcon id={t.classId} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{st.short}</span>
                    <span className="tabular block text-xs text-muted">
                      {t.hp} máu
                      {(t.tachRa === 'active' || t.tachRa === 'armed') && (
                        <Shield size={11} className="ml-1 inline align-[-1px] text-shield" aria-label="có khiên" />
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-line bg-bg/95 px-4 pb-1 pt-3 backdrop-blur">
        {locked ? (
          <div className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-surface-2 font-semibold text-muted">
            <Lock size={18} /> {submitted ? 'Đã khoá bài. Nhìn lên màn chiếu!' : 'Hết giờ, đội bạn chưa nộp bài'}
          </div>
        ) : (
          <button
            disabled={busy || choices.length === 0 || !dirty}
            onClick={() => void run({ type: 'answer', choices, target })}
            className="press h-14 w-full rounded-2xl font-display text-xl font-bold"
            style={{
              background: submitted && !dirty ? 'var(--color-good)' : 'var(--color-gold)',
              color: submitted && !dirty ? '#06240f' : 'var(--color-on-gold)',
              opacity: 1,
            }}
          >
            {busy ? 'Đang gửi…' : submitted && !dirty ? 'Đã chốt · sửa được đến hết giờ' : submitted ? 'Cập nhật đáp án' : `Chốt ${choices.length || ''} đáp án`}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Kết quả câu ---------- */

function MyResult({ view, classId }: { view: ClientView; classId: ClassId }) {
  const r = view.reveal!;
  const q = view.question!;
  const res = r.results[classId];
  let dealt = 0;
  let taken = 0;
  let healed = 0;
  let blocked = false;
  for (const e of r.events) {
    if ((e.type === 'hit' || e.type === 'reflect') && e.from === classId) dealt += e.amount;
    if ((e.type === 'hit' || e.type === 'reflect') && e.to === classId) taken += e.amount;
    if (e.type === 'hit' && e.to === classId && e.mitigated === 'tach-ra') blocked = true;
    if (e.type === 'self' && e.team === classId) taken += e.amount;
    if (e.type === 'heal' && e.team === classId) healed += e.amount;
  }
  const out = r.events.some((e) => e.type === 'eliminated' && e.team === classId);
  const before = r.hpBefore[classId];
  const after = r.hpAfter[classId];

  return (
    <div className="flex flex-1 flex-col gap-4">
      {res ? (
        <Panel className="rise flex flex-col gap-3 p-5 text-center">
          {res.perfect ? (
            <div className="flex items-center justify-center gap-2 font-display text-2xl font-bold text-good">
              <Sparkles /> Hoàn hảo!
            </div>
          ) : (
            <div className="font-display text-2xl font-bold">
              Đúng {res.correctCount}/{r.correct.length}
              {res.wrongCount > 0 && <span className="text-bad"> · sai {res.wrongCount}</span>}
            </div>
          )}
          {!res.answered && <div className="text-muted">Đội bạn không nộp bài câu này.</div>}
          <div className="grid grid-cols-3 gap-2 text-sm">
            <ResultStat icon={<Swords size={18} />} label="Gây ra" value={dealt} color="var(--color-gold)" />
            <ResultStat icon={<X size={18} />} label="Nhận vào" value={taken} color="var(--color-bad)" />
            <ResultStat icon={<Heart size={18} />} label="Hồi" value={healed} color="var(--color-good)" />
          </div>
          {res.target && dealt > 0 && (
            <div className="text-sm text-muted">
              Mục tiêu: <ClassName id={res.target} className="font-semibold" />
              {res.autoTarget && ' (tự động)'}
            </div>
          )}
          {blocked && <div className="text-sm text-shield">Khiên Tách Ra đã chặn đòn đánh vào bạn.</div>}
          {before !== undefined && after !== undefined && (
            <div className="tabular text-muted">
              Máu: {before} → <span className="font-bold text-fg">{after}</span>
            </div>
          )}
          {out && <div className="rounded-xl bg-primary/20 p-2 font-semibold text-primary">Đội bạn đã bị loại</div>}
        </Panel>
      ) : (
        <Panel className="p-4 text-center text-muted">Đội bạn không còn trong trận. Cùng xem đáp án nhé!</Panel>
      )}

      <Panel className="flex flex-col gap-2 p-4">
        <div className="text-sm font-semibold text-gold">Đáp án đúng</div>
        {q.options.map((opt, i) =>
          r.correct.includes(i) ? (
            <div key={i} className="flex gap-2 text-sm leading-snug">
              <Check size={18} className="mt-0.5 shrink-0 text-good" />
              <span>
                <b>{LETTERS[i]}.</b> {opt}
              </span>
            </div>
          ) : null,
        )}
        <p className="mt-2 border-t border-line pt-2 text-sm text-muted">{r.explain}</p>
      </Panel>
    </div>
  );
}

function ResultStat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl bg-black/25 p-2">
      <span style={{ color }}>{icon}</span>
      <span className="tabular font-display text-xl font-bold">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );
}

/* ---------- Câu phân định ---------- */

function TiebreakForm({ view, offset, send }: { view: ClientView; offset: number; send: Send }) {
  const tb = view.tiebreak!;
  const me = view.me!;
  const ms = useCountdown(view.endsAt, offset);
  const [value, setValue] = useState(me.tiebreakGuess !== null ? String(me.tiebreakGuess) : '');
  const { busy, error, run } = useAction(send);
  const inIt = me.classId ? tb.contenders.includes(me.classId) : false;
  const revealed = tb.answer !== undefined;

  if (revealed) {
    return (
      <Panel className="rise flex flex-col items-center gap-2 p-6 text-center">
        <div className="text-muted">Đáp án</div>
        <div className="font-display text-4xl font-bold text-gold">
          {String(tb.answer).replace('.', ',')}
          {tb.unit}
        </div>
        {view.winner && (
          <div className="text-lg">
            <ClassName id={view.winner} className="font-bold" /> thắng câu phân định
          </div>
        )}
      </Panel>
    );
  }
  if (!inIt) return <Spectator text="Các đội dẫn đầu đang trả lời câu phân định. Nhìn lên màn chiếu!" />;
  const closed = view.endsAt === null;
  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run({ type: 'tiebreak', value });
      }}
    >
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Câu phân định</div>
          <h2 className="mt-1 text-lg font-bold leading-snug">{tb.prompt}</h2>
          <p className="text-sm text-muted">Nhập một con số. Gần đáp án nhất thắng, bằng nhau thì ai nộp trước thắng.</p>
        </div>
        <TimerRing ms={ms} total={GAME_CONFIG.tiebreakSeconds * 1000} size={60} />
      </div>
      <label className="flex items-center gap-2">
        <span className="sr-only">Câu trả lời</span>
        <input
          className="tabular h-16 flex-1 rounded-2xl border border-line-strong bg-surface text-center font-display text-3xl font-bold outline-none focus:border-gold"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.,]/g, ''))}
          disabled={closed}
          autoFocus
        />
        <span className="font-display text-3xl font-bold text-muted">{tb.unit}</span>
      </label>
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !value || closed} className="press h-14 rounded-2xl bg-gold font-display text-xl font-bold text-on-gold">
        {closed ? 'Đã hết giờ' : me.tiebreakGuess !== null ? `Đã chốt ${me.tiebreakGuess} · gửi lại` : 'Chốt'}
      </button>
    </form>
  );
}

/* ---------- Kết thúc ---------- */

function MyEnd({ view, classId }: { view: ClientView; classId: ClassId }) {
  const row = view.ranking?.find((r) => r.classId === classId);
  const win = view.winner === classId;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      {win ? <Crown size={64} className="text-gold" /> : <ClassIcon id={classId} size={64} />}
      <h1 className="font-display text-3xl font-bold">{win ? 'Đội bạn chiến thắng!' : row ? `Hạng ${row.place}` : 'Kết thúc'}</h1>
      {row && <p className="text-muted">Tổng sát thương gây ra: {row.dealt}</p>}
      <p className="max-w-xs text-muted">Các dân tộc bình đẳng, đoàn kết, tôn trọng và giúp nhau cùng phát triển. Cảm ơn bạn đã tham gia!</p>
    </div>
  );
}

function Spectator({ text }: { text: string }) {
  const [dot, setDot] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDot((d) => (d + 1) % 4), 600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted">
      <span className="pulse-ring h-3 w-3 rounded-full bg-gold" />
      <p>
        {text}
        <span aria-hidden>{'.'.repeat(dot)}</span>
      </p>
    </div>
  );
}
