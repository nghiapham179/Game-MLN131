import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Hand,
  Image as ImageIcon,
  ImageOff,
  Lightbulb,
  Maximize,
  Pause,
  Play,
  QrCode,
  Replace,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Slots } from '../components/question';
import { Brand, Panel, TimerRing } from '../components/ui';
import { setSoundEnabled, sfx } from '../lib/sound';
import {
  BACKUPS,
  MAIN,
  SHOW,
  buildSlots,
  currentQuestion,
  imageUrls,
  loadState,
  questionById,
  reduce,
  remaining,
  saveState,
  type Action,
  type ShowState,
} from '../lib/show';

type Do = (type: Exclude<Action['type'], 'restart'> | 'restart') => void;

export default function Show() {
  const [s, dispatch] = useReducer(reduce, undefined, () => loadState(Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(false);
  const act: Do = (type) => dispatch(type === 'restart' ? { type } : { type, now: Date.now() });

  useEffect(() => saveState(s), [s]);
  usePreload();

  // Đồng hồ: cập nhật 5 lần/giây khi đang đếm giờ
  const counting = s.phase === 'question' && s.remainingMs === null;
  useEffect(() => {
    if (!counting) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      dispatch({ type: 'tick', now: t });
    }, 200);
    return () => clearInterval(id);
  }, [counting]);

  // Âm thanh: tích tắc 5 giây cuối, mở chữ, lật đáp án, hết giờ
  const ms = remaining(s, now);
  const secs = Math.ceil(ms / 1000);
  const lastTick = useRef(-1);
  useEffect(() => {
    if (counting && secs <= 5 && secs > 0 && secs !== lastTick.current) {
      lastTick.current = secs;
      sfx.tick();
    }
  }, [secs, counting]);
  const lastOpened = useRef(s.opened);
  useEffect(() => {
    if (s.opened > lastOpened.current) sfx.block();
    lastOpened.current = s.opened;
  }, [s.opened]);
  const lastPhase = useRef(s.phase);
  useEffect(() => {
    if (s.phase === 'reveal' && lastPhase.current === 'question') (s.timeUp ? sfx.elim : sfx.start)();
    if (s.phase === 'end' && lastPhase.current !== 'end') sfx.fanfare();
    lastPhase.current = s.phase;
  }, [s.phase, s.timeUp]);

  // Phím tắt cho người dẫn
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const map: Record<string, () => void> = {
        ' ': () => act(s.phase === 'cover' || s.phase === 'end' ? 'start' : 'next'),
        enter: () => act(s.phase === 'cover' || s.phase === 'end' ? 'start' : 'next'),
        arrowright: () => act('next'),
        arrowleft: () => act('prev'),
        h: () => act('hint'),
        p: () => act('pause'),
        '+': () => act('extend'),
        '=': () => act('extend'),
        f: () => toggleFullscreen(),
      };
      const fn = map[k];
      if (!fn || e.repeat) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="poster-band h-2.5 w-full shrink-0" />
      {s.phase === 'cover' && <Cover act={act} />}
      {(s.phase === 'question' || s.phase === 'reveal') && <Round s={s} ms={ms} act={act} />}
      {s.phase === 'end' && <End s={s} act={act} />}
      <div className="fixed bottom-4 right-4 z-40 flex gap-2">
        <IconBtn label="Toàn màn hình (F)" onClick={toggleFullscreen}>
          <Maximize size={20} />
        </IconBtn>
        <IconBtn
          label={sound ? 'Tắt âm thanh' : 'Bật âm thanh'}
          onClick={() => {
            setSoundEnabled(!sound);
            setSound(!sound);
          }}
        >
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </IconBtn>
      </div>
    </div>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

/** Tải trước ảnh của mọi câu để lúc vào câu ảnh hiện ngay. */
function usePreload() {
  useEffect(() => {
    for (const src of [...MAIN, ...BACKUPS].flatMap(imageUrls)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, []);
}

/* ---------------- Màn đầu ---------------- */

const AUDIENCE_RULES: { icon: ReactNode; text: ReactNode }[] = [
  { icon: <ImageIcon />, text: <>Nhìn hình trên màn chiếu, đoán <b className="text-fg">từ khoá trong bài</b>.</> },
  { icon: <Hand />, text: <>Biết đáp án thì <b className="text-fg">giơ tay</b>, người dẫn mời ai thì người đó trả lời.</> },
  { icon: <Clock />, text: <>{MAIN.length} câu, mỗi câu <b className="text-fg">{SHOW.answerSeconds} giây</b>.</> },
  { icon: <Lightbulb />, text: <>Còn {SHOW.hintsAtRemaining.join(' và ')} giây sẽ <b className="text-fg">mở thêm một chữ cái</b> gợi ý.</> },
];

function Cover({ act }: { act: Do }) {
  return (
    <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,6fr)_minmax(0,5fr)] items-center gap-[4vw] px-[5vw] py-[4vh]">
      <StarMark className="pointer-events-none absolute -left-[6vh] top-[8vh] h-[70vh] w-[70vh] text-accent opacity-[0.06]" />
      <div className="relative flex flex-col gap-[3vh]">
        <Brand />
        <h1 className="rise font-display text-[clamp(3rem,min(7.2vw,12vh),8rem)] font-bold uppercase leading-[0.98] tracking-[0.01em]">
          <span className="block">Đuổi hình</span>
          <span className="block text-accent">bắt chữ</span>
        </h1>
        <p className="rise max-w-[34ch] text-[clamp(1.1rem,min(1.6vw,2.8vh),1.8rem)] leading-snug text-muted" style={{ animationDelay: '80ms' }}>
          Đường lối kháng chiến toàn quốc chống thực dân Pháp và quá trình đẩy mạnh kháng chiến đến thắng lợi <span className="whitespace-nowrap">(1946–1954)</span>
        </p>
        <div className="rise flex flex-wrap items-center gap-4" style={{ animationDelay: '160ms' }}>
          <PrimaryBtn onClick={() => act('start')} big>
            <Play size={26} fill="currentColor" /> Bắt đầu
          </PrimaryBtn>
          <span className="text-muted">
            hoặc bấm <Kbd>Space</Kbd>
          </span>
        </div>
        <SiteQr />
      </div>
      <Panel className="rise relative flex flex-col gap-[2.4vh] p-[min(2.4vw,4vh)] shadow-[0_10px_30px_-12px_rgb(60_35_20/0.35)]" style={{ animationDelay: '120ms' }}>
        <h2 className="font-display text-[clamp(1.2rem,min(1.8vw,3.2vh),2rem)] font-bold">Cách chơi</h2>
        <ol className="flex flex-col gap-[2vh]">
          {AUDIENCE_RULES.map((r, i) => (
            <li key={i} className="flex items-start gap-4">
              <span aria-hidden className="grid h-[min(3vw,5vh)] min-h-10 w-[min(3vw,5vh)] min-w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent [&>svg]:h-1/2 [&>svg]:w-1/2">
                {r.icon}
              </span>
              <span className="pt-1 text-[clamp(1rem,min(1.45vw,2.6vh),1.6rem)] leading-snug text-muted">{r.text}</span>
            </li>
          ))}
        </ol>
        <ShortcutLegend />
      </Panel>
    </div>
  );
}

/** Mã QR dẫn tới chính trang game, để mọi người mở xem lại trên điện thoại. */
function SiteQr() {
  const url = window.location.origin;
  return (
    <div className="rise flex items-center gap-[1.4vw]" style={{ animationDelay: '220ms' }}>
      <div className="shrink-0 rounded-2xl bg-white p-[min(0.8vw,1.3vh)] border border-line-strong shadow-[0_0_0_5px_rgb(179_38_30/0.12)]">
        <QRCodeSVG value={url} size={200} level="M" marginSize={0} title="Mã QR mở trang trò chơi" style={{ width: 'min(14vw, 24vh)', height: 'auto', display: 'block' }} />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[clamp(1rem,min(1.4vw,2.5vh),1.6rem)] font-semibold">
          <QrCode size={20} className="shrink-0 text-accent" /> Quét mã để mở trò chơi
        </div>
        <div className="mt-1 break-all text-[clamp(0.9rem,min(1.15vw,2.1vh),1.35rem)] text-muted">{url.replace(/^https?:\/\//, '')}</div>
      </div>
    </div>
  );
}

function ShortcutLegend() {
  const items: [string, string][] = [
    ['Space', 'lật đáp án / câu tiếp'],
    ['H', 'mở thêm 1 chữ'],
    ['P', 'tạm dừng'],
    ['+', 'cộng 15 giây'],
    ['← →', 'câu trước / sau'],
    ['F', 'toàn màn hình'],
  ];
  return (
    <div className="border-t border-line pt-[1.6vh]">
      <div className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-faint">Phím tắt cho người dẫn</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-muted">
        {items.map(([k, t]) => (
          <span key={k} className="flex items-center gap-2">
            <Kbd>{k}</Kbd> {t}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Một câu ---------------- */

function Round({ s, ms, act }: { s: ShowState; ms: number; act: Do }) {
  const q = currentQuestion(s);
  const revealed = s.phase === 'reveal';
  const paused = s.remainingMs !== null;
  const slots = buildSlots(q.answer, s.hints, revealed ? 'all' : s.opened);
  const nextHintAt = [...SHOW.hintsAtRemaining].sort((a, b) => b - a)[s.opened];
  const toNext = nextHintAt === undefined ? null : Math.max(0, Math.ceil((ms - nextHintAt * 1000) / 1000));
  const last = s.index + 1 >= s.order.length;
  const backupsLeft = BACKUPS.length - s.backupsUsed;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1.6vh] px-[2.2vw] pb-[1.8vh] pt-[1.8vh]">
      {/* Thanh trên */}
      <div className="flex items-center gap-[1.2vw]">
        <Brand compact />
        <div className="rounded-full bg-accent px-4 py-1.5 font-display text-[clamp(0.85rem,1.05vw,1.25rem)] font-semibold tracking-[0.12em] text-on-accent">ĐUỔI HÌNH BẮT CHỮ</div>
        {!revealed && (
          <div className="flex items-center gap-2 rounded-full bg-surface-2 px-4 py-1.5 text-[clamp(0.9rem,1.1vw,1.3rem)] text-muted" aria-live="polite">
            <Lightbulb size={18} className="text-accent" />
            {paused ? (
              <b className="text-fg">Đang tạm dừng</b>
            ) : toNext !== null ? (
              <>
                Mở chữ gợi ý sau <b className="tabular text-fg">{toNext}s</b>
              </>
            ) : (
              <>Đã mở {s.opened} chữ</>
            )}
          </div>
        )}
        {revealed && s.timeUp && <div className="rise rounded-full bg-bad px-5 py-1.5 font-display text-[clamp(1rem,1.3vw,1.5rem)] font-bold text-white">Hết giờ!</div>}
        <div className="ml-auto flex items-center gap-[1.2vw]">
          <div className="text-right">
            <div className="text-[clamp(0.8rem,0.95vw,1.1rem)] text-muted">Câu</div>
            <div className="tabular font-display text-[clamp(1.8rem,2.6vw,3.2rem)] font-bold leading-none">
              {s.index + 1}
              <span className="text-[0.55em] text-faint">/{s.order.length}</span>
            </div>
          </div>
          <TimerRing ms={revealed ? 0 : ms} total={SHOW.answerSeconds * 1000} paused={paused} size={Math.round(Math.min(window.innerHeight * 0.12, 120))} />
        </div>
      </div>

      {/* Hình */}
      <QuestionImages key={q.id} srcs={imageUrls(q)} number={s.index + 1} />

      {/* Ô chữ */}
      <div className="shrink-0 text-[clamp(1.8rem,min(4.2vw,7.2vh),5.2rem)]">
        <Slots key={`${q.id}-${revealed}`} slots={slots} solved={revealed} />
      </div>

      {/* Kiến thức sau khi lật đáp án */}
      {revealed && (
        <div className="rise flex shrink-0 items-start gap-4 rounded-2xl border border-line border-l-[6px] border-l-accent bg-surface px-5 py-[1.4vh] shadow-[0_6px_20px_-12px_rgb(60_35_20/0.4)]">
          <Lightbulb className="mt-1 shrink-0 text-accent" size={28} />
          <div>
            <div className="font-display text-[clamp(1rem,1.2vw,1.4rem)] font-bold text-accent">Kiến thức</div>
            <p className="text-[clamp(1rem,min(1.35vw,2.4vh),1.6rem)] leading-snug">{q.explain}</p>
          </div>
        </div>
      )}

      {/* Nút người dẫn */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 pr-[110px]">
        <GhostBtn onClick={() => act('prev')} disabled={s.index === 0} kbd="←">
          <ChevronLeft size={18} /> Câu trước
        </GhostBtn>
        {!revealed ? (
          <>
            <GhostBtn onClick={() => act('hint')} disabled={s.opened >= s.hints.length} kbd="H">
              <Lightbulb size={18} /> Mở thêm 1 chữ
            </GhostBtn>
            <GhostBtn onClick={() => act('pause')} kbd="P">
              {paused ? <Play size={18} /> : <Pause size={18} />} {paused ? 'Tiếp tục' : 'Tạm dừng'}
            </GhostBtn>
            <GhostBtn onClick={() => act('extend')} kbd="+">
              <Clock size={18} /> +{SHOW.extendSeconds} giây
            </GhostBtn>
            <GhostBtn
              onClick={() => confirm('Đổi sang câu dự phòng? Câu này sẽ được thay và đếm giờ lại.') && act('swapBackup')}
              disabled={backupsLeft === 0}
            >
              <Replace size={18} /> Câu dự phòng ({backupsLeft})
            </GhostBtn>
            <PrimaryBtn onClick={() => act('reveal')}>
              <Eye size={20} /> Lật đáp án <Kbd dark>Space</Kbd>
            </PrimaryBtn>
          </>
        ) : (
          <PrimaryBtn onClick={() => act('next')}>
            {last ? 'Xem tổng kết' : `Câu ${s.index + 2}`} <ChevronRight size={20} /> <Kbd dark>Space</Kbd>
          </PrimaryBtn>
        )}
      </div>
    </div>
  );
}

/** Các hình của câu xếp cạnh nhau, giữa là dấu "+", như đuổi hình bắt chữ trên truyền hình. */
function QuestionImages({ srcs, number }: { srcs: string[]; number: number }) {
  return (
    <div className="flex min-h-0 flex-1 items-stretch gap-[1vw]">
      {srcs.map((src, i) => (
        <div key={src} className="contents">
          {i > 0 && (
            <span aria-hidden className="self-center font-display text-[clamp(2rem,4vw,4.5rem)] font-bold text-accent">
              +
            </span>
          )}
          <OneImage src={src} label={`Hình ${i + 1}/${srcs.length} của câu ${number}`} delay={i * 120} />
        </div>
      ))}
    </div>
  );
}

function OneImage({ src, label, delay }: { src: string; label: string; delay: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative grid min-h-0 min-w-0 flex-1 place-items-center overflow-hidden rounded-2xl border border-line-strong bg-white shadow-[0_8px_24px_-14px_rgb(60_35_20/0.45)]">
      {failed ? (
        <div className="flex flex-col items-center gap-2 p-4 text-center text-muted">
          <ImageOff size={40} />
          Không tải được ảnh
        </div>
      ) : (
        // absolute: ảnh co theo khung, không đẩy khung to theo kích thước gốc của ảnh
        <img
          src={src}
          alt={label}
          className="rise absolute inset-0 h-full w-full object-contain p-[1vh]"
          style={{ animationDelay: `${delay}ms` }}
          onError={() => setFailed(true)}
          draggable={false}
        />
      )}
    </div>
  );
}

/* ---------------- Tổng kết ---------------- */

function End({ s, act }: { s: ShowState; act: Do }) {
  const qs = s.order.map(questionById);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[2.4vh] px-[3vw] py-[3vh]">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-accent">
            <Sparkles size={16} /> Tổng kết
          </div>
          <h1 className="font-display text-[clamp(1.8rem,min(3.6vw,6vh),4rem)] font-bold leading-tight">{qs.length} từ khoá của bài hôm nay</h1>
        </div>
        <Brand compact />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-[min(1.2vw,2vh)]">
        {qs.map((q, i) => (
          <div key={q.id} className="rise flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="flex min-h-0 flex-1 gap-px bg-white">
              {imageUrls(q).map((src) => (
                <div key={src} className="relative min-w-0 flex-1">
                  <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain p-1" draggable={false} />
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 px-3 py-[1vh]">
              <span className="tabular font-display text-[clamp(0.85rem,1vw,1.2rem)] font-bold text-faint">{i + 1}</span>
              <span className="truncate font-display text-[clamp(1rem,min(1.6vw,2.8vh),1.9rem)] font-bold text-accent">{q.answer.toLocaleUpperCase('vi')}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 pr-[110px]">
        <p className="max-w-[60%] text-[clamp(1rem,1.3vw,1.45rem)] text-muted">
          Kháng chiến <span className="font-semibold text-fg">toàn dân, toàn diện, lâu dài, dựa vào sức mình là chính</span> đã đưa đến Điện Biên Phủ và Hiệp định Giơnevơ. Cảm ơn mọi người đã tham gia!
        </p>
        <div className="flex gap-2">
          <GhostBtn onClick={() => act('prev')} kbd="←">
            <ChevronLeft size={18} /> Câu {qs.length}
          </GhostBtn>
          <GhostBtn onClick={() => confirm('Chơi lại từ câu 1?') && act('restart')}>
            <RotateCcw size={18} /> Chơi lại
          </GhostBtn>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Nút ---------------- */

/** Bỏ focus sau khi bấm chuột, để phím Space không bấm lại nút vừa chọn. */
const blurAfter = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
  fn();
  e.currentTarget.blur();
};

function PrimaryBtn({ onClick, children, big = false }: { onClick: () => void; children: ReactNode; big?: boolean }) {
  return (
    <button
      onClick={blurAfter(onClick)}
      className={`press flex items-center gap-2 rounded-2xl bg-accent font-display font-bold text-on-accent ${big ? 'h-[clamp(3.5rem,8vh,5rem)] px-8 text-[clamp(1.3rem,min(2vw,3.4vh),2.2rem)]' : 'min-h-12 px-5 text-[clamp(1rem,1.2vw,1.35rem)]'}`}
    >
      {children}
    </button>
  );
}

function GhostBtn({ onClick, children, disabled, kbd }: { onClick: () => void; children: ReactNode; disabled?: boolean; kbd?: string }) {
  return (
    <button
      onClick={blurAfter(onClick)}
      disabled={disabled}
      className="press flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-[clamp(0.9rem,1.05vw,1.2rem)] font-semibold text-muted"
    >
      {children}
      {kbd && <Kbd>{kbd}</Kbd>}
    </button>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={blurAfter(onClick)} aria-label={label} title={label} className="press grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-muted">
      {children}
    </button>
  );
}

/** Ngôi sao năm cánh như trên cờ và tranh cổ động, chỉ để trang trí. */
function StarMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <polygon points="50.00,5.00 61.29,37.47 95.65,38.17 68.26,58.93 78.21,91.83 50.00,72.20 21.79,91.83 31.74,58.93 4.35,38.17 38.71,37.47" fill="currentColor" />
    </svg>
  );
}

function Kbd({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <kbd
      className={`rounded-md border px-1.5 py-0.5 font-sans text-[0.75em] font-semibold leading-none ${dark ? 'border-white/35 bg-white/15 text-on-accent' : 'border-line-strong bg-surface-2 text-muted'}`}
    >
      {children}
    </kbd>
  );
}
