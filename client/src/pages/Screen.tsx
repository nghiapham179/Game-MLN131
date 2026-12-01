import { BookOpen, Check, Crown, Lightbulb, Shield, Swords, Volume2, VolumeX, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CLASSES, CLASS_BY_ID } from '../../../shared/classes';
import { GAME_CONFIG } from '../../../shared/config';
import type { ClassId, ClientView, RevealEvent, TeamState } from '../../../shared/types';
import { BucketChip, PromptText, RulesList, Verdict, bucketColor, fmt } from '../components/question';
import { Brand, ClassIcon, ClassName, ConnectionPill, HpBar, Panel, TimerRing } from '../components/ui';
import { CLASS_STYLE } from '../lib/classStyle';
import { useCountdown, useGame, useReducedMotion } from '../lib/game';
import { describe, useRevealPlayback, type Step } from '../lib/reveal';
import { setSoundEnabled, sfx } from '../lib/sound';

export default function Screen() {
  const { view, status, offset } = useGame('screen');
  const [sound, setSound] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ConnectionPill status={status} />
      <div className="brocade h-1.5 w-full shrink-0" />
      {!view ? (
        <div className="grid flex-1 place-items-center text-muted">Đang kết nối máy chủ…</div>
      ) : (
        <ScreenBody view={view} offset={offset} />
      )}
      <button
        className="press fixed bottom-4 right-4 z-40 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-muted"
        onClick={() => {
          setSoundEnabled(!sound);
          setSound(!sound);
        }}
        aria-label={sound ? 'Tắt âm thanh' : 'Bật âm thanh'}
        title={sound ? 'Tắt âm thanh' : 'Bật âm thanh'}
      >
        {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
      </button>
    </div>
  );
}

function ScreenBody({ view, offset }: { view: ClientView; offset: number }) {
  switch (view.phase) {
    case 'lobby':
      return <Lobby view={view} />;
    case 'intro':
      return <Intro view={view} />;
    case 'question':
    case 'locked':
    case 'reveal':
      return <Battle view={view} offset={offset} />;
    case 'tiebreak':
      return <Tiebreak view={view} offset={offset} />;
    case 'end':
      return <End view={view} />;
  }
}

/* ---------------- Sảnh chờ ---------------- */

function Lobby({ view }: { view: ClientView }) {
  const url = `${window.location.origin}/play`;
  const display = url.replace(/^https?:\/\//, '');
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,4fr)_minmax(0,7fr)] gap-[2.5vw] p-[2.5vw]">
      <div className="flex min-h-0 flex-col justify-center gap-[3vh]">
        <Brand />
        <h1 className="font-display text-[clamp(2rem,3.4vw,4rem)] font-bold leading-[1.05]">
          Quét mã để <span className="text-gold">chọn đội</span>
        </h1>
        <div className="rounded-3xl bg-white p-4 shadow-[0_0_0_6px_rgb(245_184_61/0.25)] self-start">
          <QRCodeSVG value={url} size={240} level="M" marginSize={0} style={{ width: 'min(16vw, 30vh)', height: 'auto' }} />
        </div>
        <div className="flex items-end gap-6">
          <div>
            <div className="text-sm uppercase tracking-[0.18em] text-muted">Mã phòng</div>
            <div className="tabular font-display text-[clamp(2.8rem,5vw,5.5rem)] font-bold leading-none tracking-[0.12em] text-gold">{view.roomCode}</div>
          </div>
          <div className="pb-1 text-lg text-muted">
            hoặc vào <span className="font-semibold text-fg">{display}</span>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-col justify-center gap-[2.2vh]">
        <Panel className="p-[1.4vw]">
          <h2 className="mb-[1.6vh] flex items-center gap-2 font-display text-[clamp(1.2rem,1.6vw,1.9rem)] font-bold">
            <BookOpen className="text-gold" /> Luật chơi
          </h2>
          <RulesList className="grid-flow-col grid-cols-2 grid-rows-4" />
        </Panel>
        <div className="grid grid-cols-3 gap-3">
          {CLASSES.map((c, i) => {
            const claimed = view.claimed.includes(c.id);
            const online = view.connected.includes(c.id);
            return (
              <div
                key={c.id}
                className="rise flex items-center gap-3 rounded-2xl border p-[1vw] transition-[border-color,background-color] duration-300"
                style={{
                  animationDelay: `${i * 60}ms`,
                  borderColor: claimed ? CLASS_STYLE[c.id].color : 'var(--color-line)',
                  background: claimed ? CLASS_STYLE[c.id].soft : 'var(--color-surface)',
                }}
              >
                <ClassIcon id={c.id} size={48} dim={!claimed} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[clamp(1rem,1.35vw,1.6rem)] font-bold leading-tight">{c.name}</div>
                  <div
                    className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold"
                    style={{ color: claimed ? (online ? 'var(--color-good)' : 'var(--color-bad)') : 'var(--color-faint)' }}
                  >
                    {claimed && <span className="h-2 w-2 rounded-full" style={{ background: 'currentColor' }} />}
                    {claimed ? (online ? 'Sẵn sàng' : 'Mất kết nối') : `Còn trống · ${c.role}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Giới thiệu class ---------------- */

function Intro({ view }: { view: ClientView }) {
  const ids = view.teams.map((t) => t.classId);
  // Cỡ chữ theo cả chiều rộng lẫn chiều cao để vừa máy chiếu 1280×720 / 1366×768 mà không cắt thẻ.
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[2vh] p-[2.5vw]">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-sm uppercase tracking-[0.18em] text-gold">Ôn bài trước khi vào trận</div>
          <h1 className="font-display text-[clamp(1.5rem,min(3.4vw,5.5vh),3.6rem)] font-bold">Sáu đội · sáu khái niệm Mác – Lênin</h1>
        </div>
        <Brand compact />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-[min(1vw,1.6vh)]">
        {CLASSES.filter((c) => ids.includes(c.id)).map((c, i) => (
          <div
            key={c.id}
            className="rise flex min-h-0 flex-col gap-[1.2vh] overflow-hidden rounded-2xl border bg-surface p-[min(1.3vw,2.2vh)]"
            style={{ animationDelay: `${i * 80}ms`, borderColor: `${CLASS_STYLE[c.id].color}66` }}
          >
            <div className="flex items-center gap-3">
              <ClassIcon id={c.id} size={Math.round(Math.min(window.innerHeight * 0.06, 52))} />
              <div className="min-w-0">
                <div className="font-display text-[clamp(1.05rem,min(1.7vw,3.2vh),1.8rem)] font-bold leading-tight" style={{ color: CLASS_STYLE[c.id].color }}>
                  {c.name}
                </div>
                <div className="text-[clamp(0.75rem,min(0.95vw,1.8vh),1rem)] text-muted">{c.concept}</div>
              </div>
            </div>
            <p className="text-[clamp(0.85rem,min(1.25vw,2.3vh),1.5rem)] leading-snug">{c.definition}</p>
            <div className="tabular mt-auto text-[clamp(0.75rem,min(0.95vw,1.8vh),1rem)] text-muted">
              <span className="font-semibold text-fg">{c.hp}</span> máu · sát thương <span className="font-semibold text-fg">×{c.dmgMult}</span> · {c.role}
            </div>
            <div className="rounded-xl bg-black/25 px-3 py-[0.8vh]">
              <div className="text-[clamp(0.8rem,min(1vw,1.9vh),1.05rem)] font-semibold text-gold">{c.passive.name}</div>
              <div className="text-[clamp(0.75rem,min(0.92vw,1.75vh),1rem)] leading-snug text-muted">{c.passive.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Trận đấu ---------------- */

function Battle({ view, offset }: { view: ClientView; offset: number }) {
  const q = view.question!;
  const reduced = useReducedMotion();
  const ms = useCountdown(view.endsAt, offset, view.paused ? view.remainingMs : null);
  const reveal = view.phase === 'reveal' ? view.reveal : null;

  const onStep = (s: Step) => {
    if (s.kind === 'answer') sfx.start();
    else if (s.kind === 'hit') {
      const e = s.events[0] as Extract<RevealEvent, { type: 'hit' }>;
      if (e.mitigated === 'tach-ra') sfx.block();
      else sfx.hit(e.amount >= 25);
    } else if (s.kind === 'reflect' || s.kind === 'self') sfx.hit(false);
    else if (s.kind === 'heal') sfx.heal();
    else if (s.kind === 'tach-ra-armed') sfx.block();
    else if (s.kind === 'eliminated') sfx.elim();
  };
  const pb = useRevealPlayback(reveal, reduced, onStep);

  // Tiếng tích tắc 5 giây cuối
  const secs = Math.ceil(ms / 1000);
  const lastTick = useRef(-1);
  useEffect(() => {
    if (view.phase === 'question' && !view.paused && secs <= 5 && secs > 0 && secs !== lastTick.current) {
      lastTick.current = secs;
      sfx.tick();
    }
  }, [secs, view.phase, view.paused]);

  const banner = useRoundBanner(q.round, q.roundTitle);
  const shown = !!(reveal && pb.answerShown);

  return (
    <div className="relative flex flex-1 flex-col gap-[1.4vw] overflow-hidden p-[2vw]">
      {/* Thanh trên */}
      <div className="flex items-center gap-6">
        <Brand compact />
        <div className="flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm">
          <span className="font-display font-bold text-gold">VÒNG {q.round}</span>
          <span className="text-muted">{q.roundTitle}</span>
        </div>
        <div className="flex items-center gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Swords size={16} className="text-good" /> {q.kind === 'sort' ? 'mỗi thẻ đúng' : 'điền đúng'} −{fmt(q.hit)}
          </span>
          <span className="flex items-center gap-1.5">
            <X size={16} className="text-muted" /> {q.wrong > 0 ? `${q.kind === 'sort' ? 'thẻ sai' : 'sai'} tự −${fmt(q.wrong)}` : 'sai không bị trừ máu'}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <div className="text-right">
            <div className="text-sm text-muted">Câu</div>
            <div className="tabular font-display text-3xl font-bold leading-none">
              {q.number}
              <span className="text-lg text-faint">/{q.total}</span>
            </div>
          </div>
          <TimerRing ms={view.phase === 'question' ? ms : 0} total={GAME_CONFIG.answerSeconds * 1000} paused={view.paused} />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-[1.4vw]">
        {/* Câu hỏi */}
        <div className="flex min-h-0 flex-col gap-4">
          <Panel className="p-[1.4vw]">
            <div className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-gold">
              {q.kind === 'sort' ? 'Xếp mỗi thẻ vào đúng nhóm · xếp sai không bị trừ máu' : 'Điền từ còn thiếu · gõ không dấu vẫn được'}
            </div>
            <h2 className={`font-bold leading-tight ${q.kind === 'fill' ? 'text-[clamp(1.6rem,2.6vw,3rem)]' : 'text-[clamp(1.35rem,2vw,2.4rem)]'}`}>
              <PromptText prompt={q.prompt} answer={shown ? q.fillAnswer : undefined} />
            </h2>
            {q.kind === 'sort' && !shown && (
              <div className="mt-3 flex flex-wrap gap-2">
                {q.buckets.map((b, i) => (
                  <BucketChip key={i} index={i} label={b} size="lg" />
                ))}
              </div>
            )}
          </Panel>
          {q.kind === 'sort' ? (
            <SortBoard view={view} shown={shown} />
          ) : (
            <FillBoard view={view} shown={shown} />
          )}
          {/* Ô dành riêng cho dải mô tả đòn + thẻ kiến thức: không đè lên đáp án */}
          {(reveal || view.phase === 'locked') && (
            <div className="flex min-h-[min(7.5rem,13vh)] shrink-0 items-center justify-center">
              {view.phase === 'locked' ? (
                <div className="rise rounded-full bg-gold px-8 py-3 font-display text-2xl font-bold text-on-gold">Hết giờ! Chờ công bố đáp án…</div>
              ) : !reveal ? null : pb.done ? (
                <div className="rise flex w-full items-start gap-4 rounded-2xl border border-gold/50 bg-[#2a1d14] px-5 py-3">
                  <Lightbulb className="mt-1 shrink-0 text-gold" size={28} />
                  <div>
                    <div className="font-display text-lg font-bold text-gold">Kiến thức</div>
                    <p className="text-[clamp(1rem,1.3vw,1.45rem)] leading-snug">{reveal.explain}</p>
                  </div>
                </div>
              ) : pb.current && pb.current.kind !== 'answer' ? (
                <EventBanner key={pb.step} step={pb.current} />
              ) : null}
            </div>
          )}
        </div>

        {/* Đội */}
        <div className="flex min-h-0 flex-col gap-3">
          {view.teams.map((t) => (
            <TeamRow
              key={t.classId}
              team={t}
              hp={pb.displayHp?.[t.classId] ?? t.hp}
              submitted={view.submitted.includes(t.classId)}
              phase={view.phase}
              step={pb.step}
              current={pb.current}
              reduced={reduced}
            />
          ))}
        </div>
      </div>


      {banner}
    </div>
  );
}

/** Danh sách thẻ. Sau khi công bố: nhóm đúng của từng thẻ và các đội xếp đúng. */
/**
 * Thu nhỏ chữ của bảng thẻ từng bước cho tới khi không thẻ nào bị tràn
 * (máy chiếu 1280×720 / 1366×768 thấp hơn màn thiết kế). Tính lại khi đổi câu, công bố hoặc đổi kích thước.
 */
function useFitBoard(key: string, base: string) {
  const ref = useRef<HTMLOListElement>(null);
  const [fit, setFit] = useState(1);
  const [size, setSize] = useState(0);
  useEffect(() => {
    const el = ref.current;
    const on = () => setSize((n) => n + 1);
    // Khung bảng đổi kích thước (đổi độ phân giải, bật F11) hoặc font tải xong: tính lại.
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(on) : null;
    if (el && ro) ro.observe(el);
    void document.fonts?.ready.then(on);
    return () => ro?.disconnect();
  }, []);
  // Tính trong một lượt: đặt cỡ chữ trực tiếp, đo, giảm dần tới khi vừa, rồi mới lưu vào state.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const over = () => Array.from(el.children).some((c) => c.scrollHeight > c.clientHeight + 1);
    let f = 1;
    el.style.fontSize = `calc(${f} * ${base})`;
    while (f > 0.55 && over()) {
      f = Math.round((f - 0.05) * 100) / 100;
      el.style.fontSize = `calc(${f} * ${base})`;
    }
    setFit(f);
  }, [key, size, base]);
  return { ref, fit };
}

function SortBoard({ view, shown }: { view: ClientView; shown: boolean }) {
  const q = view.question!;
  const results = (shown ? Object.entries(view.reveal!.results) : []) as [ClassId, { placements?: (number | null)[] }][];
  const two = q.items.length > 5;
  const base = two ? 'clamp(0.9rem,1.15vw,1.4rem)' : 'clamp(1rem,1.4vw,1.6rem)';
  const { ref, fit } = useFitBoard(`${q.id}-${shown}-${Object.keys(view.reveal?.results ?? {}).length}`, base);
  return (
    <ol ref={ref} className={`grid min-h-0 flex-1 auto-rows-fr gap-2.5 ${two ? 'grid-cols-2' : 'grid-cols-1'}`} style={{ fontSize: `calc(${fit} * ${base})` }}>
      {q.items.map((item, i) => {
        const sol = q.solution?.[i];
        const right = shown && sol !== undefined ? results.filter(([, r]) => r.placements?.[i] === sol).map(([id]) => id) : [];
        return (
          <li
            key={i}
            className="flex min-h-0 items-center gap-[0.7em] overflow-hidden rounded-2xl border px-3 py-1 transition-[background-color,border-color] duration-500"
            style={{
              borderColor: shown && sol !== undefined ? `${bucketColor(sol)}99` : 'var(--color-line-strong)',
              background: shown && sol !== undefined ? `${bucketColor(sol)}14` : 'var(--color-surface-2)',
            }}
          >
            <span className="tabular grid h-[2.1em] w-[2.1em] shrink-0 place-items-center rounded-xl bg-black/30 font-display text-[1.1em] font-bold text-gold">{i + 1}</span>
            <div className="min-w-0 flex-1">
              {/* Nhãn nhóm nằm ngay sau chữ (cùng dòng nếu còn chỗ) để thẻ thấp, chữ không phải thu nhỏ nhiều */}
              <div className="font-medium leading-snug">
                {item}
                {shown && sol !== undefined && (
                  <span className="rise ml-2 inline-flex flex-wrap items-center gap-1.5 align-middle">
                    <BucketChip index={sol} label={q.buckets[sol]} size="em" />
                    {right.length > 0 && (
                      <span className="inline-flex items-center gap-0.5" aria-label="Các đội xếp đúng">
                        {right.map((id) => (
                          <ClassIcon key={id} id={id} size={20} />
                        ))}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Câu điền từ: trước khi công bố chỉ hiện đội nào đã nộp, sau đó hiện câu trả lời của từng đội. */
function FillBoard({ view, shown }: { view: ClientView; shown: boolean }) {
  const results = view.reveal?.results ?? {};
  return (
    <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 content-start gap-3">
      {view.teams
        .filter((t) => t.alive || results[t.classId])
        .map((t) => {
          const r = results[t.classId];
          const done = view.submitted.includes(t.classId);
          return (
            <div key={t.classId} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4">
              <ClassIcon id={t.classId} size={40} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-muted">{CLASS_STYLE[t.classId].short}</div>
                <div className="truncate font-display text-[clamp(1.1rem,1.6vw,1.9rem)] font-bold">
                  {shown ? (r?.text ? r.text : <span className="text-faint">không điền</span>) : done ? <span className="text-gold">Đã chốt</span> : <span className="text-faint">Đang nghĩ…</span>}
                </div>
              </div>
              {shown && r?.text && <Verdict ok={r.perfect} size={30} />}
            </div>
          );
        })}
    </div>
  );
}

function EventBanner({ step }: { step: Step }) {
  const text = describe(step.events[0]);
  const tone =
    step.kind === 'heal' ? 'var(--color-good)' : step.kind === 'tach-ra-armed' ? 'var(--color-shield)' : step.kind === 'eliminated' ? 'var(--color-primary)' : 'var(--color-fg)';
  return (
    <div
      className="rise rounded-full border border-line-strong bg-[#120b09]/95 px-7 py-3 font-display text-[clamp(1.1rem,1.7vw,1.9rem)] font-bold shadow-2xl"
      style={{ color: tone }}
    >
      {text}
    </div>
  );
}

function TeamRow({
  team,
  hp,
  submitted,
  phase,
  step,
  current,
  reduced,
}: {
  team: TeamState;
  hp: number;
  submitted: boolean;
  phase: ClientView['phase'];
  step: number;
  current: Step | null;
  reduced: boolean;
}) {
  const st = CLASS_STYLE[team.classId];
  const ref = useRef<HTMLDivElement>(null);
  const id = team.classId;

  // Sự kiện của nhịp hiện tại liên quan tới đội này
  const mine = useMemo(() => {
    if (!current) return { delta: 0, attacker: false, blocked: false, armed: false, out: false };
    let delta = 0;
    let attacker = false;
    let blocked = false;
    let armed = false;
    let out = false;
    for (const e of current.events) {
      if (e.type === 'hit') {
        if (e.to === id) {
          delta -= e.amount;
          if (e.mitigated === 'tach-ra') blocked = true;
        }
        if (e.from === id) attacker = true;
      } else if (e.type === 'reflect') {
        if (e.to === id) delta -= e.amount;
        if (e.from === id) attacker = true;
      } else if (e.type === 'self' && e.team === id) delta -= e.amount;
      else if (e.type === 'heal' && e.team === id) delta += e.amount;
      else if (e.type === 'tach-ra-armed' && e.team === id) armed = true;
      else if (e.type === 'eliminated' && e.team === id) out = true;
    }
    return { delta, attacker, blocked, armed, out };
  }, [current, id]);

  // Rung khi trúng đòn (WAAPI, chỉ transform)
  useEffect(() => {
    if (reduced || !ref.current) return;
    if (mine.delta < 0 && !mine.blocked) {
      ref.current.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-7px)' },
          { transform: 'translateX(6px)' },
          { transform: 'translateX(-3px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
      );
    } else if (mine.attacker) {
      ref.current.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }], {
        duration: 300,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      });
    }
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const dead = !team.alive && hp <= 0;
  const shieldActive = team.tachRa === 'active' || team.tachRa === 'armed';

  return (
    <div
      ref={ref}
      className="relative flex flex-1 items-center gap-4 rounded-2xl border px-4 transition-[opacity,border-color,background-color] duration-500"
      style={{
        borderColor: mine.attacker ? st.color : mine.delta < 0 ? 'var(--color-bad)' : 'var(--color-line)',
        background: mine.attacker ? st.soft : 'var(--color-surface)',
        opacity: dead ? 0.42 : 1,
      }}
    >
      <ClassIcon id={id} size={50} dim={dead} />
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="truncate font-display text-[clamp(1rem,1.35vw,1.5rem)] font-bold">
            {/* màn chiếu hẹp (dưới 1280px) dùng tên rút gọn để không bị cắt */}
            <span className="max-xl:hidden">{CLASS_BY_ID[id].name}</span>
            <span className="hidden max-xl:inline">{CLASS_STYLE[id].short}</span>
            {shieldActive && <Shield size={18} className="ml-2 inline align-[-2px] text-shield" aria-label="Có khiên" />}
          </span>
          <span className="tabular font-display text-[clamp(1rem,1.35vw,1.5rem)] font-bold">
            {dead ? 'Bị loại' : Math.max(0, Math.round(hp))}
            {!dead && <span className="text-sm text-faint">/{team.maxHp}</span>}
          </span>
        </div>
        <HpBar hp={Math.max(0, hp)} max={team.maxHp} color={st.color} height={14} />
      </div>
      {phase === 'question' && team.alive && (
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-[background-color,color] duration-200"
          style={{ background: submitted ? 'var(--color-good)' : 'rgb(0 0 0 / 0.3)', color: submitted ? '#06240f' : 'var(--color-faint)' }}
          aria-label={submitted ? 'Đã chốt' : 'Chưa chốt'}
        >
          <Check size={18} strokeWidth={3} />
        </span>
      )}
      {mine.delta !== 0 && (
        <span
          key={step}
          className="float-up pointer-events-none absolute left-1/2 top-1 font-display text-3xl font-bold"
          style={{ color: mine.delta > 0 ? 'var(--color-good)' : 'var(--color-bad)', textShadow: '0 2px 12px rgb(0 0 0 / 0.6)' }}
        >
          {mine.delta > 0 ? `+${mine.delta}` : mine.delta}
        </span>
      )}
      {mine.blocked && (
        <span key={`b${step}`} className="float-up pointer-events-none absolute left-1/2 top-1 font-display text-2xl font-bold text-shield">
          MIỄN
        </span>
      )}
      {mine.out && (
        <span className="rise absolute right-4 rounded-full bg-primary px-3 py-1 font-display text-sm font-bold text-white">LOẠI</span>
      )}
    </div>
  );
}

/** Băng rôn "VÒNG N" khi sang vòng mới. */
function useRoundBanner(round: number, title: string) {
  const seen = useRef<number | null>(null);
  const [show, setShow] = useState<number | null>(null);
  useEffect(() => {
    if (seen.current === round) return;
    seen.current = round;
    setShow(round);
  }, [round]);
  useEffect(() => {
    if (show === null) return;
    const t = setTimeout(() => setShow(null), 2300);
    return () => clearTimeout(t);
  }, [show]);
  if (show === null) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center bg-bg/80">
      <div className="rise text-center">
        <div className="brocade mx-auto mb-5 h-2 w-48 rounded-full" />
        <div className="font-display text-[clamp(3rem,7vw,8rem)] font-bold leading-none text-gold">VÒNG {show}</div>
        <div className="mt-3 text-[clamp(1.3rem,2.4vw,2.6rem)] font-semibold">{title}</div>
        <div className="mt-2 text-lg text-muted">
          Sát thương cơ bản {GAME_CONFIG.rounds[show]?.hit}
          {(GAME_CONFIG.rounds[show]?.wrong ?? 0) > 0 ? ` · sai tự mất ${GAME_CONFIG.rounds[show]?.wrong}` : ' · trả lời sai không bị trừ máu'}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Công bố đội thắng ---------------- */

/** Màn toàn khung công bố đội thắng, tự chuyển sang bục vinh danh sau vài giây (bấm để qua ngay). */
function WinnerStage({ winner, row, visible, onSkip }: { winner: ClassId; row?: { hp: number; dealt: number }; visible: boolean; onSkip: () => void }) {
  const st = CLASS_STYLE[winner];
  const def = CLASS_BY_ID[winner];
  return (
    <div
      className="win-stage absolute inset-0 z-30 grid cursor-pointer place-items-center overflow-hidden bg-bg"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none' }}
      onClick={onSkip}
      role="dialog"
      aria-label={`Đội ${def.name} chiến thắng`}
    >
      <div
        aria-hidden
        className="win-rays absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2 opacity-40"
        style={{ ['--ray' as string]: `${st.color}55` }}
      />
      <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 45%, ${st.color}33, transparent 55%)` }} />
      <div className="relative flex flex-col items-center gap-[2vh] text-center">
        <Crown className="win-pop text-gold" style={{ width: '7vh', height: '7vh' }} />
        <div className="win-pop text-[clamp(1rem,1.6vw,1.8rem)] font-semibold uppercase tracking-[0.3em] text-gold" style={{ animationDelay: '120ms' }}>
          Đội chiến thắng
        </div>
        <div className="win-pop" style={{ animationDelay: '220ms' }}>
          <ClassIcon id={winner} size={Math.round(Math.min(window.innerHeight * 0.24, 240))} />
        </div>
        <h1
          className="win-pop font-display text-[clamp(3rem,7.5vw,9rem)] font-bold leading-none"
          style={{ color: st.color, animationDelay: '360ms', textShadow: `0 0 40px ${st.color}55` }}
        >
          {def.name}
        </h1>
        <div className="win-pop text-[clamp(1rem,1.5vw,1.7rem)] text-muted" style={{ animationDelay: '480ms' }}>
          {def.concept}
        </div>
        {row && (
          <div className="win-pop tabular mt-[1vh] flex gap-3 text-[clamp(1rem,1.4vw,1.6rem)]" style={{ animationDelay: '600ms' }}>
            <span className="rounded-full border border-line-strong px-5 py-1.5">{row.hp > 0 ? `Còn ${row.hp} máu` : 'Trụ đến cuối'}</span>
            <span className="rounded-full border border-line-strong px-5 py-1.5">Gây {row.dealt} sát thương</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Câu phân định ---------------- */

function Tiebreak({ view, offset }: { view: ClientView; offset: number }) {
  const tb = view.tiebreak!;
  const ms = useCountdown(view.endsAt, offset);
  const revealed = tb.answer !== undefined;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 p-[3vw] text-center">
      <div className="text-sm uppercase tracking-[0.2em] text-gold">Câu phân định · gần đáp án nhất thắng</div>
      <h2 className="max-w-5xl text-[clamp(1.6rem,3vw,3.2rem)] font-bold leading-tight">{tb.prompt}</h2>
      {!revealed && <TimerRing ms={ms} total={GAME_CONFIG.tiebreakSeconds * 1000} size={120} />}
      {revealed && (
        <div className="rise font-display text-[clamp(3rem,7vw,7rem)] font-bold text-gold">
          {String(tb.answer).replace('.', ',')}
          {tb.unit}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-4">
        {tb.contenders.map((id) => {
          const g = tb.guesses?.[id];
          const win = revealed && view.winner === id;
          return (
            <div
              key={id}
              className="flex items-center gap-3 rounded-2xl border px-5 py-4"
              style={{ borderColor: win ? 'var(--color-gold)' : 'var(--color-line)', background: win ? 'rgb(245 184 61 / 0.15)' : 'var(--color-surface)' }}
            >
              <ClassIcon id={id} size={44} />
              <div className="text-left">
                <ClassName id={id} className="font-display text-xl font-bold" />
                <div className="tabular text-lg text-muted">
                  {revealed ? (g !== undefined ? `${String(g).replace('.', ',')}${tb.unit}` : 'Không trả lời') : tb.submitted.includes(id) ? 'Đã chốt' : 'Đang nghĩ…'}
                </div>
              </div>
              {win && <Crown className="text-gold" size={28} />}
            </div>
          );
        })}
      </div>
      {revealed && tb.explain && <p className="max-w-3xl text-lg text-muted">{tb.explain}</p>}
    </div>
  );
}

/* ---------------- Kết thúc ---------------- */

function End({ view }: { view: ClientView }) {
  const ranking = view.ranking ?? [];
  const top = ranking.slice(0, 3);
  const rest = ranking.slice(3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const heights: Record<number, string> = { 1: '62%', 2: '46%', 3: '34%' };
  const played = useRef(false);
  const [announce, setAnnounce] = useState(true);
  useEffect(() => {
    if (!played.current) {
      played.current = true;
      sfx.fanfare();
    }
    const t = setTimeout(() => setAnnounce(false), 6000);
    return () => clearTimeout(t);
  }, []);
  const champ = ranking.find((r) => r.place === 1);
  return (
    <div className="relative flex flex-1 flex-col gap-6 p-[2.5vw]">
      {view.winner && <WinnerStage winner={view.winner} row={champ} visible={announce} onSkip={() => setAnnounce(false)} />}
      <div className="text-center">
        <div className="text-sm uppercase tracking-[0.2em] text-gold">Kết thúc trận</div>
        <h1 className="font-display text-[clamp(2.2rem,4.4vw,4.8rem)] font-bold leading-tight">
          {view.winner && (
            <>
              <ClassName id={view.winner} /> chiến thắng!
            </>
          )}
        </h1>
      </div>
      <div className="flex min-h-0 flex-1 items-end justify-center gap-6">
        {order.map((r, i) => (
          <div key={r.classId} className="rise flex w-[18vw] flex-col items-center gap-3" style={{ height: '100%', animationDelay: `${i * 120}ms` }}>
            <div className="mt-auto flex flex-col items-center gap-2">
              {r.place === 1 && <Crown className="text-gold" size={48} />}
              <ClassIcon id={r.classId} size={r.place === 1 ? 96 : 72} />
              <ClassName id={r.classId} className="text-center font-display text-[clamp(1.1rem,1.6vw,1.8rem)] font-bold" />
              <div className="tabular text-muted">
                {r.hp > 0 ? `${r.hp} máu` : `Loại ở câu ${r.eliminatedAt}`} · gây {r.dealt}
              </div>
            </div>
            <div
              className="grid w-full place-items-start justify-center rounded-t-2xl pt-4 font-display text-5xl font-bold"
              style={{
                height: heights[r.place],
                background: `linear-gradient(180deg, ${CLASS_STYLE[r.classId].soft}, transparent)`,
                borderTop: `3px solid ${CLASS_STYLE[r.classId].color}`,
              }}
            >
              {r.place}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-6 pr-14">
        <div className="flex gap-3">
          {rest.map((r) => (
            <div key={r.classId} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2">
              <span className="font-display font-bold text-faint">{r.place}</span>
              <ClassIcon id={r.classId} size={28} />
              <ClassName id={r.classId} className="font-semibold" />
            </div>
          ))}
        </div>
        <p className="max-w-[46%] text-right text-[clamp(1rem,1.3vw,1.4rem)] text-muted">
          Trên sân chơi có đội thắng, nhưng bài học của chương này là: <span className="font-semibold text-fg">các dân tộc bình đẳng, đoàn kết, tôn trọng và giúp nhau cùng phát triển.</span>
        </p>
      </div>
    </div>
  );
}
