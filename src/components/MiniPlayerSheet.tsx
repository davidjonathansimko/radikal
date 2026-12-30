'use client';

// Fereastra noua a playerului mic. Mai multe infatisari (admin), toate in culorile RADIKAL (negru / alb, fara accent colorat):
// copertă, titlu cu defilare, buton spre articol, anterior/urmator (apasat lung = derulare), optiuni de redare,
// lista de ascultare cu imagini si categorii, apoi recomandate, ultimele si serii.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { hub, useAudioHub, getNav, listWindow, RATES, type HubTrack } from '@/lib/audioHub';
import { fetchCatalog, type Catalog, type CatalogTrack } from '@/lib/audioCatalog';
import { useUiSettings, type MiniSheetStyle } from '@/lib/uiSettings';
import { useLanguage } from '@/hooks/useLanguage';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { backCloseLeavingByLink } from '@/hooks/useBackClose';
import { useTestimonyRubrics } from '@/hooks/useTestimonyRubrics';
import { useSectionNames } from '@/hooks/useSectionNames';
import { TestimonyEnrichProvider, chapterShort, useEnrich, useTestimonyEnrich } from '@/hooks/useTestimonyCover';
import { useDurations, fmtDuration, sumDurations, type Dur } from '@/hooks/useDurations';
import { fetchTestimonyGroups, type TestimonyGroups } from '@/lib/testimonyCatalog';
import { useTrackTitles, useCategories, categoryOf } from '@/hooks/useTrackTitles';
import { useSeriesTitle } from '@/lib/blogSeries';
import AnimatedPlayIcon from '@/components/AnimatedPlayIcon';
import { Cover, PlayIcon, ReplayIcon, SeekBar, fmt, useSheetDrag } from '@/components/MiniPlayerParts';

const T = {
  de: { queue: 'Hörliste', nowPlaying: 'Läuft gerade', shuffle: 'Zufälliger Artikel', repeat: 'Artikel wiederholen', myList: 'Meine Hörliste fortsetzen', replay: 'Nochmal', recommended: 'Empfohlene Blogs', latest: 'Letzte Blogs', series: 'Serie', random: 'Zufälligen Artikel wiedergeben', stop: 'Beenden', open: 'Zum Artikel', close: 'Schließen', sleep: 'Einschlafen', off: 'Aus', end: 'Bis zum Ende', min: 'Min.', offline: 'Offline speichern', offlineOn: 'Offline gespeichert', empty: 'Keine Audiodatei verfügbar. Tippe auf Play, um es erneut zu versuchen.', modeStop: 'Danach Ende', modeContinue: 'Weiter abspielen', modeRepeat: 'Artikel wiederholen', prev: 'Zurück', next: 'Weiter', hold: 'Gedrückt halten zum Spulen', speed: 'Geschwindigkeit', missing: 'Die Audiodatei in dieser Sprache gibt es noch nicht. Bitte hab etwas Geduld und schau später wieder vorbei.', upNext: 'Als Nächstes', all: 'Ganze Liste', less: 'Weniger' },
  en: { queue: 'Listening list', nowPlaying: 'Now playing', shuffle: 'Random article', repeat: 'Repeat article', myList: 'Resume my listening list', replay: 'Replay', recommended: 'Recommended blogs', latest: 'Latest blogs', series: 'Series', random: 'Play a random article', stop: 'Stop', open: 'Go to article', close: 'Close', sleep: 'Sleep timer', off: 'Off', end: 'Until the end', min: 'min', offline: 'Save offline', offlineOn: 'Saved offline', empty: 'No audio available. Tap Play to try again.', modeStop: 'Stop after', modeContinue: 'Keep playing', modeRepeat: 'Repeat article', prev: 'Previous', next: 'Next', hold: 'Hold to seek', speed: 'Playback speed', missing: 'The audio file in this language does not exist yet. Please be patient and check back later.', upNext: 'Up next', all: 'Full list', less: 'Less' },
  ro: { queue: 'Lista de ascultare', nowPlaying: 'Acum rulează', shuffle: 'Articol aleatoriu', repeat: 'Repetă articolul', myList: 'Continuă lista mea de ascultare', replay: 'Din nou', recommended: 'Bloguri recomandate', latest: 'Ultimele bloguri', series: 'Serie', random: 'Redă un articol aleatoriu', stop: 'Oprește', open: 'Spre articol', close: 'Închide', sleep: 'Temporizator de somn', off: 'Oprit', end: 'Până la sfârșit', min: 'min', offline: 'Salvează pe telefon', offlineOn: 'Salvat pe telefon', empty: 'Nu există audio. Atinge Play ca să încerci din nou.', modeStop: 'Apoi se oprește', modeContinue: 'Continuă', modeRepeat: 'Repetă articolul', prev: 'Înapoi', next: 'Înainte', hold: 'Ține apăsat ca să derulezi', speed: 'Viteza de redare', missing: 'Încă nu există fișierul audio în limba selectată. Vă rugăm să aveți răbdare și să reveniți.', upNext: 'Urmează', all: 'Toată lista', less: 'Mai puțin' },
  ru: { queue: 'Список прослушивания', nowPlaying: 'Сейчас играет', shuffle: 'Случайная статья', repeat: 'Повторить статью', myList: 'Продолжить мой список', replay: 'Ещё раз', recommended: 'Рекомендуемые блоги', latest: 'Последние блоги', series: 'Серия', random: 'Случайная статья', stop: 'Остановить', open: 'К статье', close: 'Закрыть', sleep: 'Таймер сна', off: 'Выкл.', end: 'До конца', min: 'мин', offline: 'Сохранить офлайн', offlineOn: 'Сохранено офлайн', empty: 'Аудио недоступно. Нажмите Play, чтобы повторить.', modeStop: 'Потом стоп', modeContinue: 'Дальше', modeRepeat: 'Повторить статью', prev: 'Назад', next: 'Далее', hold: 'Удерживайте для перемотки', speed: 'Скорость', missing: 'Аудиофайла на выбранном языке пока нет. Пожалуйста, наберитесь терпения и загляните позже.', upNext: 'Далее', all: 'Весь список', less: 'Меньше' },
} as const;

type Variant = Exclude<MiniSheetStyle, 'classic'>;

const TESTIMONIES: Record<string, string> = { de: 'Zeugnisse', en: 'Testimonies', ro: 'Mărturii', ru: 'Свидетельства' };

/** Culorile ferestrei: totul monocrom, adaptat temei (hartie = ton cald fix; cover si smoke = mereu inchise). */
function darkPal(panel: string) {
  return {
    forced: true,
    panel: `${panel} text-white border-white/10`,
    ink: 'text-white',
    soft: 'text-white/65',
    card: 'bg-white/10',
    line: 'border-white/15',
    primary: 'bg-white text-black',
    activeRow: 'border-white/60 bg-white/15',
    idleRow: 'border-white/10 bg-white/[0.06]',
    seg: 'bg-white/10',
    accent: '#ffffff',
  };
}
function lightPal(panel: string) {
  return {
    forced: false,
    panel: `${panel} text-black dark:text-white border-black/10 dark:border-white/15`,
    ink: 'text-black dark:text-white',
    soft: 'text-black/55 dark:text-white/55',
    card: 'bg-black/[0.05] dark:bg-white/10',
    line: 'border-black/15 dark:border-white/20',
    primary: 'bg-black text-white dark:bg-white dark:text-black',
    activeRow: 'border-black/50 bg-black/[0.07] dark:border-white/50 dark:bg-white/10',
    idleRow: 'border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.05]',
    seg: 'bg-black/[0.05] dark:bg-white/10',
    accent: '',
  };
}

function palette(variant: Variant) {
  switch (variant) {
    case 'cover':
      return darkPal('bg-neutral-950');
    case 'smoke':
      return darkPal('bg-neutral-950/80 backdrop-blur-2xl backdrop-saturate-150');
    case 'aura':
      return darkPal('bg-neutral-950');
    case 'aura2':
    case 'aura3':
    case 'auradeck':
    case 'auradeck2':
      return lightPal('bg-white dark:bg-neutral-950');
    case 'glass':
      return lightPal('bg-white/70 dark:bg-black/50 backdrop-blur-2xl backdrop-saturate-150');
    case 'frost':
      return lightPal('bg-white/90 dark:bg-neutral-900/90 backdrop-blur-xl backdrop-saturate-150');
    case 'mist':
      return lightPal('bg-white/80 dark:bg-black/65 backdrop-blur-2xl backdrop-saturate-150');
    case 'pearl':
      return lightPal('bg-white/85 dark:bg-white/[0.14] backdrop-blur-2xl backdrop-saturate-150');
    case 'paper':
      return {
        forced: false,
        panel: 'bg-[#f3ead7] text-[#3a2c1c] dark:text-[#3a2c1c] border-[#3a2c1c]/15 font-serif',
        ink: 'text-[#3a2c1c] dark:text-[#3a2c1c]',
        soft: 'text-[#3a2c1c]/65 dark:text-[#3a2c1c]/65',
        card: 'bg-[#3a2c1c]/[0.08]',
        line: 'border-[#3a2c1c]/25',
        primary: 'bg-[#3a2c1c] text-[#f3ead7] dark:text-[#f3ead7]',
        activeRow: 'border-[#3a2c1c]/60 bg-[#3a2c1c]/10',
        idleRow: 'border-[#3a2c1c]/15 bg-[#3a2c1c]/[0.04]',
        seg: 'bg-[#3a2c1c]/[0.08]',
        accent: '#3a2c1c',
      };
    default:
      return lightPal('bg-white dark:bg-neutral-950');
  }
}
type Pal = ReturnType<typeof palette>;

/** Lumina din copertă care se vede prin sticlă (opacitatea ei). */
const GLOW: Partial<Record<Variant, number>> = { cover: 0.45, glass: 0.25, mist: 0.35, pearl: 0.3, smoke: 0.25, frost: 0.12, aura: 0.5, aura2: 0.4, aura3: 0.42, auradeck: 0.55, auradeck2: 0.55 };

/** Titlul pe un rand; daca e mai lung decat spatiul, se misca stanga-dreapta in bucla. */
function Marquee({ text, className = '' }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    const d = i.offsetWidth - b.clientWidth;
    setShift(d > 2 ? d : 0);
  }, [text]);
  return (
    <div ref={box} className={`overflow-hidden whitespace-nowrap ${className}`}>
      <span
        ref={inner}
        className={`inline-block ${shift ? 'mini-marquee' : ''}`}
        style={shift ? ({ '--mq': `-${shift}px`, animationDuration: `${Math.max(6, shift / 16 + 4)}s` } as React.CSSProperties) : undefined}
      >
        {text || '\u00a0'}
      </span>
    </div>
  );
}

/** Atingere = pas inainte/inapoi; tinut apasat = derulare in acelasi sens. */
function HoldSeek({ dir, onTap, label, children }: { dir: 1 | -1; onTap: () => void; label: string; children: React.ReactNode }) {
  const timer = useRef<number>();
  const iv = useRef<number>();
  const held = useRef(false);
  const stop = () => {
    window.clearTimeout(timer.current);
    window.clearInterval(iv.current);
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={() => {
        held.current = false;
        timer.current = window.setTimeout(() => {
          held.current = true;
          let n = 0;
          iv.current = window.setInterval(() => {
            n += 1;
            hub.seekBy(dir * (n < 10 ? 4 : 10));
          }, 180);
        }, 400);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onTap();
      }}
      style={{ touchAction: 'manipulation', WebkitTouchCallout: 'none', userSelect: 'none' }}
      className="flex h-12 w-12 items-center justify-center rounded-full text-current active:scale-95"
    >
      {children}
    </button>
  );
}

/** Numele categoriei, cu litere mari Cinzel. */
function Cat({ name, className = '' }: { name: string; className?: string }) {
  if (!name) return null;
  return <span className={`block truncate font-cinzel text-[10px] font-semibold uppercase tracking-[0.16em] ${className}`}>{name}</span>;
}

function Eq() {
  return (
    <span className="mini-eq" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function ClockIcon({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/** Durata, mica, cu un ceas (monocrom). */
function Dura({ d, lang, className = '' }: { d: Dur | null | undefined; lang: string; className?: string }) {
  if (!d) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums ${className}`}>
      <ClockIcon />
      {fmtDuration(d.s, d.approx, lang)}
    </span>
  );
}

function Row({
  n,
  track,
  active,
  title,
  category,
  pal,
  onPlay,
  onRemove,
  label,
  dur,
  lang,
}: {
  n: number;
  track: CatalogTrack;
  active: boolean;
  title: string;
  category: string;
  pal: Pal;
  onPlay: () => void;
  onRemove?: () => void;
  /** Numarul afisat (ex. „00” in Zeugnisse); fara el: n. */
  label?: string;
  dur?: Dur | null;
  lang: string;
}) {
  const hubState = useAudioHub();
  const et = useEnrich()(track);
  const now = active && hubState.playing;
  const done = active && hubState.ended;
  return (
    <li className={`flex items-center gap-1 rounded-2xl border ${active ? pal.activeRow : pal.idleRow}`} data-now-playing={now ? 'true' : undefined} data-current={active ? 'true' : undefined}>
      {/* Piesa care ruleaza: atingerea o pune pe pauza (si invers), nu o reia de la capat. */}
      <button type="button" onClick={active && !onRemove ? () => hub.toggle() : onPlay} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left" style={{ minHeight: 0 }} aria-label={`${done ? 'Replay' : now ? 'Pause' : 'Play'}: ${title}`}>
        <span className={`flex shrink-0 items-center justify-center text-center text-sm tabular-nums ${label ? 'w-6' : 'w-5'} ${active ? `font-bold ${pal.ink}` : pal.soft}`}>{now ? <Eq /> : label ?? n}</span>
        <Cover src={et.imageUrl} size={46} radius={10} info={et.cover} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm font-semibold ${pal.ink}`}>{title || '\u00a0'}</span>
          <span className="flex items-center gap-2">
            <Cat name={category} className={`min-w-0 ${pal.soft}`} />
            <Dura d={dur} lang={lang} className={pal.soft} />
          </span>
        </span>
        {!onRemove && (
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${pal.primary}`} aria-hidden="true">
            {done ? <ReplayIcon size={16} /> : <PlayIcon playing={now} size={15} />}
          </span>
        )}
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className={`h-10 w-10 shrink-0 ${pal.soft}`} aria-label="Remove">✕</button>
      )}
    </li>
  );
}

/** „Aura": o piesa ca o carte intr-un sir orizontal (copertă, număr, titlu); cea care rulează are inel. */
function TrackCard({ track, active, now, label, title, pal, onPlay, size = 112, ring = 'ring-white/80', emph = false }: { track: CatalogTrack; active: boolean; now: boolean; label: string; title: string; pal: Pal; onPlay: () => void; size?: number; ring?: string; emph?: boolean | 'soft' }) {
  const et = useEnrich()(track);
  // Piesa curenta creste putin si straluceste, celelalte se retrag (`soft`: diferenta foarte mica).
  const [on, off, fade] = emph === 'soft' ? [1.05, 0.95, 0.88] : [1.06, 0.92, 0.72];
  const emphStyle: React.CSSProperties | undefined = emph
    ? { transform: active ? `scale(${on})` : `scale(${off})`, opacity: active ? 1 : fade, transition: 'transform 0.35s ease, opacity 0.35s ease', transformOrigin: 'bottom center' }
    : undefined;
  return (
    <li className="shrink-0 snap-center" style={{ width: size + 4, ...emphStyle }} data-current={active ? 'true' : undefined}>
      <button type="button" onClick={onPlay} aria-label={`${now ? 'Pause' : 'Play'}: ${title}`} className="block w-full text-left" style={{ minHeight: 0, minWidth: 0 }}>
        <span className={`relative block rounded-2xl p-0.5 ${active ? `ring-2 ${ring}` : ''}`} style={emph && active ? { boxShadow: '0 14px 34px rgba(0,0,0,0.38)' } : undefined}>
          <Cover src={et.imageUrl} size={size} radius={14} info={et.cover} />
          <span className="font-mont absolute left-2 top-2 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white dark:text-white">{label}</span>
          {now && <span className="absolute bottom-2 right-2 rounded-full bg-black/60 p-1 text-white dark:text-white"><Eq /></span>}
        </span>
        <span className={`font-mont mt-1.5 line-clamp-2 text-[11px] font-semibold leading-snug ${active ? pal.ink : pal.soft}`}>{title || '\u00a0'}</span>
      </button>
    </li>
  );
}

/** „Deck": bara cu capitolele listei; atingi un capitol si vezi doar piesele lui (ramane la indemana si cu 20 de capitole). */
function ChapterChips({ chapters, shown, playing, onPick, pal }: { chapters: { id: string; name: string }[]; shown?: string; playing?: string; onPick: (id: string) => void; pal: Pal }) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }, [shown]);
  return (
    <div className="scrollbar-hide -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" style={{ scrollbarWidth: 'none' }} data-testid="chapter-chips">
      {chapters.map((c) => {
        const on = c.id === shown;
        return (
          <button
            key={c.id}
            ref={on ? active : undefined}
            type="button"
            onClick={() => onPick(c.id)}
            aria-pressed={on}
            className={`font-mont relative shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? `border-transparent ${pal.primary}` : `${pal.line} ${pal.ink}`}`}
            style={{ minHeight: 0, minWidth: 0 }}
          >
            {c.name}
            {c.id === playing && !on && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-current" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function ShuffleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 3h5v5" />
      <path d="M4 20 21 3" />
      <path d="M21 16v5h-5" />
      <path d="m15 15 6 6" />
      <path d="M4 4l5 5" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

export default function ModernSheet({ onClose, variant }: { onClose: () => void; variant: Variant }) {
  const s = useAudioHub();
  const ui = useUiSettings();
  const { language } = useLanguage();
  const lang = (['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de') as keyof typeof T;
  const t = T[lang];
  const clear00 = variant === 'clear00';
  const deck = variant === 'deck' || variant === 'deck2';
  const deck2 = variant === 'deck2';
  // „Aura 03" / „Aura Deck Mix 02": fereastra pe aproape tot ecranul, iar coperta (sau cartile) se potrivesc singure ca totul sa incapa.
  const fit = variant === 'aura3' || variant === 'auradeck2';
  const aura2 = variant === 'aura2' || variant === 'aura3';
  const mix = variant === 'auradeck' || variant === 'auradeck2';
  const aura = variant === 'aura' || aura2 || mix;
  const thumb = variant === 'thumb';
  const pinned = variant === 'clear' || deck || aura || thumb;
  /** Variantele care arata lista activa intreaga (nu fereastra de 3 din „Hörliste”). */
  const fullList = pinned || clear00;
  const cats = useCategories();
  const rubrics = useTestimonyRubrics(lang);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [groups, setGroups] = useState<TestimonyGroups | null>(null);
  const [offline, setOffline] = useState<'idle' | 'busy' | 'saved'>('idle');
  useBodyScrollLock(true);
  const drag = useSheetDrag(onClose);
  const scroller = useRef<HTMLDivElement>(null);
  // Capitole pliate / deschise de cititor („Clar") si capitolul ales in bara („Deck"); fara alegere se urmareste piesa care ruleaza.
  const [openCh, setOpenCh] = useState<Record<string, boolean>>({});
  const [pickCh, setPickCh] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const carousel = useRef<HTMLUListElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const lastCenter = useRef(-1);
  const progScroll = useRef(0);
  const [fitPx, setFitPx] = useState(variant === 'aura3' ? 150 : 124);
  const [, setVh] = useState(0);
  useEffect(() => {
    if (!fit) return;
    const on = () => setVh(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [fit]);
  // Cat ramane liber (sau cat lipseste) in zona care se deruleaza se adauga / se scoate din coperta (Aura 03) sau din carti (Mix 02):
  // totul incape, iar „Ganze Liste” nu ajunge niciodata sub bara de comenzi. Se opreste singura cand nu mai e nimic de potrivit.
  useLayoutEffect(() => {
    if (!fit || showAll) return;
    const sc = scroller.current;
    const inner = fitRef.current;
    if (!sc || !inner) return;
    const cs = getComputedStyle(sc);
    const spare = sc.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - inner.offsetHeight;
    if (Math.abs(spare) < 3) return;
    const [lo, hi] = variant === 'aura3' ? [84, 230] : [80, 150];
    setFitPx((c) => Math.max(lo, Math.min(hi, Math.round(c + spare))));
  });

  useEffect(() => {
    let alive = true;
    void fetchCatalog().then((c) => alive && setCatalog(c));
    void fetchTestimonyGroups().then((g) => alive && setGroups(g));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const raw = s.track;
  useEffect(() => {
    if (!raw || !ui.offlineAudio) return;
    let alive = true;
    void fetch(`/api/blog-audio?slug=${encodeURIComponent(raw.audioSlug ?? raw.slug)}&language=${lang}`)
      .then((r) => r.json())
      .then((d) => (d?.audioUrl ? hub.isOffline(d.audioUrl) : false))
      .then((v) => alive && setOffline(v ? 'saved' : 'idle'))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [raw, ui.offlineAudio, lang]);

  const latest = useMemo(() => (catalog?.all ?? []).slice(0, 8), [catalog]);
  const all = useMemo<HubTrack[]>(() => {
    const list: CatalogTrack[] = [
      ...s.list,
      ...s.queue,
      ...(catalog?.recommended ?? []),
      ...latest,
      ...(catalog?.series.flatMap((x) => x.tracks) ?? []),
      ...Object.values(groups ?? {}).flat(),
    ];
    return [...(raw ? [raw] : []), ...list.map((x) => ({ ...x, lang }))];
  }, [raw, s.list, s.queue, catalog, latest, groups, lang]);
  const titleOf = useTrackTitles(all, lang);
  const seriesTitle = useSeriesTitle(catalog ? catalog.series.map((x) => x.series) : null, lang);
  const sectionNames = useSectionNames(lang);
  const enrich = useTestimonyEnrich(lang);
  const audioSlugs = useMemo(() => Array.from(new Set(all.map((x) => x.audioSlug ?? x.slug))), [all]);
  const durations = useDurations(audioSlugs, lang);

  // Variantele cu lista intreaga: cand piesa se schimba, randul ei din lista se aduce la vedere (nu si la prima deschidere, ca sa se vada coperta).
  // Comenzile sunt fixe jos, deci derularea listei nu le mai scoate din raza degetului. „Aura” deruleaza doar caruselul, pe orizontala.
  const lastSlug = useRef(raw?.slug);
  useEffect(() => {
    if (!fullList) return;
    if (!raw || lastSlug.current === raw.slug) return;
    lastSlug.current = raw.slug;
    setPickCh(null);
    if (aura) return;
    const id = window.setTimeout(() => scroller.current?.querySelector('[data-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 300);
    return () => window.clearTimeout(id);
  }, [fullList, aura, raw]);
  // „Aura”: cartea piesei care ruleaza se aduce la mijlocul caruselului, fara sa miste pagina pe verticala.
  useEffect(() => {
    if (!aura) return;
    const box = carousel.current;
    const el = box?.querySelector<HTMLElement>('[data-current="true"]');
    if (!box || !el) return;
    progScroll.current = Date.now();
    box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [aura, raw?.slug, pickCh]);

  if (!raw) return null;
  const track = enrich(raw);
  const pal = palette(variant);
  const nav = getNav(s);
  const cat = categoryOf(cats, track, lang);
  const catOf = (x: CatalogTrack) => categoryOf(cats, { ...x, lang }, lang);
  /** La Zeugnisse numarul din capitol sta in fata titlului („01 · Titlu"), ca sa nu se repete in alta parte. */
  const title = track.cover?.chapter ? `${track.cover.num} · ${titleOf(track)}` : titleOf(track);
  const fx = ui.miniSheetFx;
  const durOf = (x: CatalogTrack) => durations[x.audioSlug ?? x.slug];
  const sumOf = (tracks: CatalogTrack[]) => sumDurations(tracks.map((x) => x.audioSlug ?? x.slug), durations);
  const activeHeading =
    s.listTitle ||
    (s.listId === 'custom' ? t.queue : s.listId === 'rec' ? t.recommended : s.listId === 'latest' ? t.latest : t.nowPlaying);
  /** Sus: capitolul care ruleaza acum + lista din care face parte (in loc de „Hörliste"). */
  const trackChapter = track.cover?.chapter ?? '';
  const testimoniesLabel = TESTIMONIES[lang];
  const rubricName = track.cover?.rubric ?? '';
  const windowHeading = s.listId === 'custom' ? t.queue : activeHeading;
  /** Cu „Clar" / „Deck" lista care ruleaza sta sus, intreaga si structurata, iar comenzile raman fixe jos. */
  /** Aceeasi lista nu se mai repeta mai jos: nici cand ruleaza exact acea sectiune, nici cand lista activa o cuprinde in intregime. */
  const hideActive = (id: string, list?: CatalogTrack[]) => {
    if (s.list.length === 0 || !(fullList || !ui.queue)) return false;
    if (s.listId === id) return true;
    if (!list || list.length === 0 || s.list.length < 2) return false;
    const have = new Set(s.list.map((x) => x.slug));
    return list.every((x) => have.has(x.slug));
  };
  const pad2 = (n: number | undefined) => String(n ?? 0).padStart(2, '0');
  const curChapterId = s.list[s.listIndex]?.chapterId;
  const chapters: { id: string; name: string }[] = [];
  s.list.forEach((x) => {
    if (x.chapterId && !chapters.some((c) => c.id === x.chapterId)) chapters.push({ id: x.chapterId, name: chapterShort(x.chapter || sectionNames[x.chapterId]) || '…' });
  });
  const shownCh = pickCh ?? curChapterId ?? chapters[0]?.id;
  /** „05 / 12": numarul piesei in capitol (ca in lista), nu pozitia in lista intreaga, ca sa nu se confunde. */
  const inChapterNums = track.chapterId ? s.list.filter((x) => x.chapterId === track.chapterId).map((x) => x.num ?? 0) : [];
  const numLabel = inChapterNums.length > 0 ? `${pad2(track.num)} / ${pad2(Math.max(...inChapterNums))}` : s.list.length > 1 ? `${s.listIndex + 1} / ${s.list.length}` : '';
  /** O piesa din „sectiunea" ei: sectiunea devine lista activa, iar piesa porneste de la inceput (cea curenta doar se pune pe pauza / reia). */
  const playIn = (id: string, tracks: CatalogTrack[], i: number, listTitle: string) =>
    void hub.playFrom(id, tracks.map((x) => ({ ...x, lang })), i, listTitle);
  /** Piesele unei liste. La Zeugnisse sunt grupate pe capitole (cu durata capitolului), numerotate „00, 01...” in fiecare; in rest 1, 2, 3.
   *  `view`: „accordion" = capitolele se pliaza (e deschis cel curent); „single" = doar capitolul ales (alegerea se face din bara cu capitole). */
  const rowsOf = (
    tracks: CatalogTrack[],
    activeIndex: (x: CatalogTrack, i: number) => boolean,
    onPlay: (i: number) => void,
    categoryOverride?: string,
    view?: { mode: 'accordion' } | { mode: 'single'; chapter?: string },
  ) => {
    const out: React.ReactNode[] = [];
    let lastChapter: string | undefined;
    tracks.forEach((x, i) => {
      if (view?.mode === 'single' && x.chapterId && x.chapterId !== view.chapter) return;
      const isOpen = view?.mode !== 'accordion' || !x.chapterId || (openCh[x.chapterId] ?? x.chapterId === curChapterId);
      if (x.chapterId && x.chapterId !== lastChapter) {
        lastChapter = x.chapterId;
        const inChapter = tracks.filter((y) => y.chapterId === x.chapterId);
        const name = x.chapter || sectionNames[x.chapterId] || '';
        if (view?.mode === 'accordion') {
          const id = x.chapterId;
          out.push(
            <li key={`ch-${id}-${i}`}>
              <button
                type="button"
                onClick={() => setOpenCh((p) => ({ ...p, [id]: !isOpen }))}
                aria-expanded={isOpen}
                className={`font-mont flex w-full items-center gap-2 px-1 pb-1 pt-3 text-left text-[11px] font-semibold uppercase tracking-[0.12em] ${pal.soft}`}
                style={{ minHeight: 0 }}
              >
                <svg className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
                <span className="truncate">{name}</span>
                <span className="h-px flex-1 bg-current opacity-15" />
                <span className="shrink-0 tabular-nums">{inChapter.length}</span>
                <Dura d={sumOf(inChapter)} lang={lang} />
              </button>
            </li>,
          );
        } else if (view?.mode !== 'single') {
          out.push(
            <li key={`ch-${x.chapterId}-${i}`} className={`flex items-center gap-2 px-1 pb-0.5 pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] ${pal.soft}`} aria-hidden="true">
              <span className="truncate">{name}</span>
              <span className="h-px flex-1 bg-current opacity-15" />
              <Dura d={sumOf(inChapter)} lang={lang} />
            </li>,
          );
        }
      }
      if (!isOpen) return;
      out.push(
        <Row
          key={`${x.slug}-${i}`}
          n={i + 1}
          label={x.chapterId ? String(x.num ?? 0).padStart(2, '0') : undefined}
          track={x}
          active={activeIndex(x, i)}
          title={titleOf({ ...x, lang })}
          category={x.table === 'testimonies' ? TESTIMONIES[lang] : categoryOverride ?? catOf(x)}
          dur={durOf(x)}
          lang={lang}
          pal={pal}
          onPlay={() => onPlay(i)}
        />,
      );
    });
    return out;
  };
  const coverSize = Math.min(210, Math.round((typeof window !== 'undefined' ? window.innerWidth : 360) * 0.5));
  // „Aura 02": coperta e cat incape pe inaltimea ecranului (restul continutului are ~490 px), ca totul sa se vada fara derulat.
  const auraCover = Math.max(100, Math.min(185, Math.round((typeof window !== 'undefined' ? window.innerHeight : 760) * 0.94 - 500)));
  const sepia = variant === 'paper' ? { filter: 'sepia(0.3)' } : undefined;

  const openLink = (cls = '') => (
    <Link
      href={track.href}
      replace
      onClick={() => { backCloseLeavingByLink(); onClose(); }}
      aria-label={t.open}
      title={t.open}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${pal.line} ${pal.ink} ${cls}`}
      style={{ minHeight: 0 }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3h7v7" />
        <path d="M21 3 10 14" />
        <path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
      </svg>
    </Link>
  );

  /** „Zeugnisse · Auch heute noch! · Kapitel 1": de la general la concret. */
  const subtitle = trackChapter ? [testimoniesLabel, rubricName, trackChapter].filter(Boolean).join(' · ') : '';
  const catChip = (
    <div className="mt-1 flex min-w-0 items-center gap-2">
      {cat && !subtitle && <span className={`truncate rounded-full border px-2 py-0.5 font-cinzel text-[10px] font-semibold uppercase tracking-[0.16em] ${pal.line} ${pal.ink}`}>{cat}</span>}
      {subtitle ? (
        <Marquee text={subtitle} className={`min-w-0 flex-1 text-[11px] font-semibold tracking-[0.04em] ${pal.soft}`} />
      ) : (
        <span className={`truncate text-xs ${pal.soft}`}>RADIKAL.</span>
      )}
    </div>
  );

  const titleCard = (
    <div className={`flex items-center gap-3 rounded-2xl p-3 ${pal.card}`}>
      <div className="min-w-0 flex-1">
        <Marquee text={title} className={`font-cinzel text-lg font-bold leading-snug ${pal.ink}`} />
        {catChip}
      </div>
      {openLink()}
    </div>
  );

  const header = (() => {
    switch (variant) {
      case 'compact':
        return (
          <div className={`flex items-center gap-3 rounded-2xl p-3 ${pal.card}`}>
            <Cover src={track.imageUrl} size={56} radius={14} info={track.cover} />
            <div className="min-w-0 flex-1">
              <Marquee text={title} className={`font-cinzel text-base font-bold leading-snug ${pal.ink}`} />
              {catChip}
            </div>
            {openLink()}
          </div>
        );
      case 'vinyl':
        return (
          <>
            <div className="mb-5 flex justify-center">
              <div
                className={`relative flex items-center justify-center rounded-full ${s.playing ? 'mini-spin' : 'mini-spin paused'}`}
                style={{ width: coverSize, height: coverSize, background: 'radial-gradient(circle, #151515 0 38%, #0a0a0a 39% 41%, #1a1a1a 42% 60%, #0d0d0d 61% 100%)', boxShadow: '0 14px 40px rgba(0,0,0,0.35)' }}
              >
                <Cover src={track.imageUrl} size={Math.round(coverSize * 0.62)} round info={track.cover} />
                <span className="absolute h-3 w-3 rounded-full bg-neutral-950 ring-2 ring-white/30" aria-hidden="true" />
              </div>
            </div>
            {titleCard}
          </>
        );
      case 'poster':
        return (
          <div className="force-white-text relative -mx-4 -mt-2 mb-4 overflow-hidden" style={{ height: Math.round(coverSize * 1.05) }}>
            {track.imageUrl ? <Image src={track.imageUrl} alt="" fill sizes="448px" className="object-cover" /> : <span className="absolute inset-0 bg-neutral-800" />}
            <span className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.25) 55%, rgba(0,0,0,0.35) 100%)' }} aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4">
              <div className="min-w-0 flex-1 text-white">
                {cat && <Cat name={cat} className="mb-1 text-white/75" />}
                <p className="line-clamp-3 font-cinzel text-xl font-bold leading-snug text-white">{title || '\u00a0'}</p>
              </div>
              <Link href={track.href} replace onClick={() => { backCloseLeavingByLink(); onClose(); }} aria-label={t.open} title={t.open} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/50 text-white" style={{ minHeight: 0 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 3h7v7" />
                  <path d="M21 3 10 14" />
                  <path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
                </svg>
              </Link>
            </div>
          </div>
        );
      case 'quiet':
        return (
          <div className="mb-1 px-1 pb-2 pt-4 text-center">
            {cat && <Cat name={cat} className={`mb-3 ${pal.soft}`} />}
            <p className={`line-clamp-4 font-cinzel text-2xl font-bold leading-snug ${pal.ink}`}>{title || '\u00a0'}</p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <span className={`h-px w-10 bg-current opacity-25 ${pal.ink}`} />
              <span className={`text-xs ${pal.soft}`}>RADIKAL.</span>
              <span className={`h-px w-10 bg-current opacity-25 ${pal.ink}`} />
            </div>
            <div className="mt-3 flex justify-center">{openLink()}</div>
          </div>
        );
      case 'split':
        return (
          <div className="flex items-center gap-4">
            <Cover src={track.imageUrl} size={128} radius={20} info={track.cover} big />
            <div className="min-w-0 flex-1">
              {cat && <Cat name={cat} className={`mb-1 ${pal.soft}`} />}
              <p className={`line-clamp-4 font-cinzel text-lg font-bold leading-snug ${pal.ink}`}>{title || '\u00a0'}</p>
              <div className="mt-2">{openLink()}</div>
            </div>
          </div>
        );
      case 'clear00':
        return (
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <Cover src={track.imageUrl} size={Math.min(coverSize, 190)} radius={24} info={track.cover} big />
            </div>
            <p className={`font-mont text-[11px] font-semibold uppercase tracking-[0.2em] ${pal.soft}`}>
              {t.nowPlaying}
              {numLabel ? ` · ${numLabel}` : ''}
            </p>
            <p className={`font-mont mt-1 text-xl font-bold leading-snug ${pal.ink}`} data-testid="clear-title">
              {title || '\u00a0'}
            </p>
            <p className={`font-mont mt-1 text-xs ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            <div className="mt-2 flex justify-center">{openLink()}</div>
          </div>
        );
      case 'auradeck':
      case 'auradeck2':
        return (
          <div className="flex items-center gap-3">
            <span className="shrink-0 rounded-2xl" style={{ boxShadow: '0 10px 30px rgba(0,0,0,0.35)' }}>
              <Cover src={track.imageUrl} size={68} radius={16} info={track.cover} />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-mont text-[10px] font-semibold uppercase tracking-[0.2em] ${pal.soft}`}>
                {t.nowPlaying}
                {numLabel ? ` · ${numLabel}` : ''}
              </p>
              <p className={`font-mont line-clamp-2 text-base font-bold leading-snug ${pal.ink}`} data-testid="aura-title">
                {title || '\u00a0'}
              </p>
              <p className={`font-mont truncate text-[11px] ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            </div>
            {openLink()}
          </div>
        );
      case 'aura2':
      case 'aura3':
        return (
          <div className="text-center">
            <div className="mb-2 flex justify-center">
              <Cover src={track.imageUrl} size={variant === 'aura3' ? fitPx : auraCover} radius={22} info={track.cover} big />
            </div>
            <p className={`font-mont text-[10px] font-semibold uppercase tracking-[0.2em] ${pal.soft}`}>
              {t.nowPlaying}
              {numLabel ? ` · ${numLabel}` : ''}
            </p>
            <p className={`font-mont mt-0.5 line-clamp-2 text-lg font-bold leading-tight ${pal.ink}`} data-testid="aura-title">
              {title || '\u00a0'}
            </p>
            <p className={`font-mont mt-0.5 truncate text-[11px] ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
          </div>
        );
      case 'aura':
        return (
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <Cover src={track.imageUrl} size={Math.min(coverSize, 210)} radius={28} info={track.cover} big />
            </div>
            <p className={`font-mont text-[11px] font-semibold uppercase tracking-[0.2em] ${pal.soft}`}>
              {t.nowPlaying}
              {numLabel ? ` · ${numLabel}` : ''}
            </p>
            <p className={`font-mont mt-1 text-xl font-bold leading-snug ${pal.ink}`} data-testid="aura-title">
              {title || '\u00a0'}
            </p>
            <p className={`font-mont mt-1 text-xs ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            <div className="mt-2 flex justify-center">{openLink()}</div>
          </div>
        );
      case 'thumb':
        return (
          <div className="flex items-center gap-3">
            <Cover src={track.imageUrl} size={64} radius={16} info={track.cover} />
            <div className="min-w-0 flex-1">
              <p className={`font-mont text-[10px] font-semibold uppercase tracking-[0.16em] ${pal.soft}`}>
                {t.nowPlaying}
                {numLabel ? ` · ${numLabel}` : ''}
              </p>
              <p className={`font-mont line-clamp-2 text-base font-bold leading-snug ${pal.ink}`} data-testid="thumb-title">
                {title || '\u00a0'}
              </p>
              <p className={`font-mont truncate text-[11px] ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            </div>
            {openLink()}
          </div>
        );
      case 'clear':
        return (
          <div className="text-center">
            <div className="mb-3 flex justify-center">
              <Cover src={track.imageUrl} size={Math.min(coverSize, 150)} radius={22} info={track.cover} big />
            </div>
            <p className={`font-mont text-[11px] font-semibold uppercase tracking-[0.18em] ${pal.soft}`}>
              {t.nowPlaying}
              {numLabel ? ` · ${numLabel}` : ''}
            </p>
            <p className={`font-mont mt-1 text-lg font-bold leading-snug ${pal.ink}`} data-testid="clear-title">
              {title || '\u00a0'}
            </p>
            <p className={`font-mont mt-1 text-xs ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            <div className="mt-2 flex justify-center">{openLink()}</div>
          </div>
        );
      case 'deck':
      case 'deck2':
        return (
          <div className="flex items-center gap-3">
            <Cover src={track.imageUrl} size={60} radius={14} info={track.cover} />
            <div className="min-w-0 flex-1">
              <p className={`font-mont text-[10px] font-semibold uppercase tracking-[0.16em] ${pal.soft}`}>
                {t.nowPlaying}
                {numLabel ? ` · ${numLabel}` : ''}
              </p>
              <p className={`font-mont line-clamp-2 text-sm font-bold leading-snug ${pal.ink}`} data-testid="deck-title">
                {title || '\u00a0'}
              </p>
              <p className={`font-mont truncate text-[11px] ${pal.soft}`}>{subtitle || cat || 'RADIKAL.'}</p>
            </div>
            {openLink()}
          </div>
        );
      default:
        return (
          <>
            <div className="mb-4 flex justify-center" style={sepia}>
              <Cover src={track.imageUrl} size={coverSize} radius={28} info={track.cover} big />
            </div>
            {titleCard}
          </>
        );
    }
  })();

  const section = (heading: string, rows: React.ReactNode, key: string, total?: Dur | null, sub?: string) => (
    <section key={key} className="mt-7">
      <h3 className={`${sub ? 'mb-1' : 'mb-3'} flex items-center gap-3 font-cinzel text-xs font-semibold uppercase tracking-[0.2em] ${pal.ink}`}>
        <span className="truncate">{heading}</span>
        <span className="h-px flex-1 bg-current opacity-15" aria-hidden="true" />
        <Dura d={total} lang={lang} className="font-sans normal-case tracking-normal" />
      </h3>
      {sub && <p className={`font-mont mb-3 text-[10px] font-medium uppercase tracking-[0.22em] ${pal.soft}`} data-testid="section-sub">{sub}</p>}
      <ol className="space-y-2">{rows}</ol>
    </section>
  );

  const bigPlay = thumb ? 80 : mix ? 66 : aura2 ? 60 : variant === 'vinyl' ? 64 : pinned ? 64 : 72;

  const speedChip = ui.playbackSpeed ? (
    <button
      type="button"
      onClick={() => hub.setRate(RATES[(Math.max(0, RATES.indexOf(s.rate)) + 1) % RATES.length])}
      aria-label={`${t.speed}: ${s.rate}×`}
      title={t.speed}
      data-testid="sheet-speed"
      className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums active:scale-95 ${pal.line} ${pal.ink}`}
      style={{ minHeight: 0, minWidth: 0 }}
    >
      {String(s.rate).replace('.', lang === 'en' ? '.' : ',')}×
    </button>
  ) : null;

  const seekBlock = (
    <div className={pinned ? '' : 'mt-5'}>
      <SeekBar
        position={s.position}
        duration={s.duration}
        onSeek={(v) => hub.seek(v)}
        className={`w-full ${pal.accent ? '' : 'accent-black dark:accent-white'}`}
        style={pal.accent ? { accentColor: pal.accent } : undefined}
        disabled={s.loading || s.restored}
      />
      <div className={`flex items-center justify-between text-xs tabular-nums ${pal.soft}`}>
        <span>{fmt(s.position)}</span>
        {pinned && speedChip}
        <span>{s.loading ? `${s.buildPct}%` : fmt(s.duration)}</span>
      </div>
      {s.error && <p className={`mt-2 text-center text-xs ${pal.ink}`} data-testid="audio-error">{s.missing ? t.missing : t.empty}</p>}
    </div>
  );

  const transport = (
    <div className={`${pinned ? 'mt-1' : 'mt-2'} flex items-center justify-center gap-3 ${pal.ink}`}>
      <button
        type="button"
        onClick={() => void hub.playRandom()}
        aria-label={t.shuffle}
        title={t.shuffle}
        data-testid="sheet-shuffle"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full opacity-70 active:scale-95"
        style={{ minHeight: 0, minWidth: 0 }}
      >
        <ShuffleIcon />
      </button>
      <div className="h-12 w-12">
        {nav.hasPrev ? (
          <HoldSeek dir={-1} onTap={() => void hub.prev()} label={`${t.prev} · ${t.hold}`}>
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
          </HoldSeek>
        ) : (
          <span className="flex h-12 w-12 items-center justify-center opacity-25" aria-hidden="true">
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14L9 12z" /></svg>
          </span>
        )}
      </div>
      <span className="relative flex shrink-0 items-center justify-center" style={mix ? { width: bigPlay + 14, height: bigPlay + 14 } : undefined}>
      {mix && (
        <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true" data-testid="progress-ring">
          <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.18" />
          <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 47} strokeDashoffset={2 * Math.PI * 47 * (1 - (s.duration > 0 ? Math.min(1, s.position / s.duration) : 0))} style={{ transition: 'stroke-dashoffset 0.9s linear' }} />
        </svg>
      )}
      <button
        type="button"
        onClick={() => hub.toggle()}
        aria-label={s.ended ? 'Replay' : 'Play/Pause'}
        className={`flex items-center justify-center rounded-full shadow-lg ${pal.primary}`}
        style={{ width: bigPlay, height: bigPlay }}
      >
        {s.loading ? (
          <span className="block h-7 w-7 animate-spin rounded-full border-[3px] border-current border-t-transparent" />
        ) : s.ended ? (
          <ReplayIcon size={32} />
        ) : s.playing ? (
          <PlayIcon playing size={32} />
        ) : (
          <AnimatedPlayIcon className="h-9 w-9" />
        )}
      </button>
      </span>
      <div className="h-12 w-12">
        {nav.hasNext ? (
          <HoldSeek dir={1} onTap={() => void hub.next()} label={`${t.next} · ${t.hold}`}>
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z" /></svg>
          </HoldSeek>
        ) : (
          <span className="flex h-12 w-12 items-center justify-center opacity-25" aria-hidden="true">
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z" /></svg>
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => hub.setMode(s.mode === 'repeat' ? 'continue' : 'repeat')}
        aria-label={t.repeat}
        aria-pressed={s.mode === 'repeat'}
        title={t.repeat}
        data-testid="sheet-repeat"
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:scale-95 ${s.mode === 'repeat' ? pal.primary : 'opacity-70'}`}
        style={{ minHeight: 0, minWidth: 0 }}
      >
        <RepeatIcon />
      </button>
    </div>
  );

  const hideExtras = (aura || thumb) && !showAll;
  const stopBtn = (
    <button
      type="button"
      onClick={() => {
        hub.stop();
        onClose();
      }}
      className={`mt-3 w-full rounded-2xl px-3 py-3 text-sm font-semibold ${pal.primary}`}
    >
      {t.stop}
    </button>
  );
  // Sageata care se misca arata cititorului ca lista se poate deschide (aceeasi animatie ca la vechiul „Läuft gerade").
  const toggleBtn = (
    <button
      type="button"
      onClick={() => setShowAll((v) => !v)}
      aria-expanded={showAll}
      data-testid="toggle-all"
      className={`font-mont mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold ${pal.line} ${pal.ink}`}
      style={{ minHeight: 0 }}
    >
      <svg className={showAll ? 'h-4 w-4 rotate-180' : 'mini-hint-arrow h-4 w-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
      {showAll ? t.less : `${t.all} (${s.list.length})`}
    </button>
  );
  const toggleAll = (aura || thumb) && s.list.length > 1 ? toggleBtn : null;

  /** O vibratie fina la fiecare piesa care trece prin mijlocul sirului (nu si cand sirul se centreaza singur dupa o schimbare de piesa). */
  const onCarouselScroll = () => {
    if (!fit || !ui.swipeHaptics || Date.now() - progScroll.current < 900) return;
    const box = carousel.current;
    if (!box) return;
    const mid = box.scrollLeft + box.clientWidth / 2;
    let best = -1;
    let bestD = Infinity;
    Array.from(box.children).forEach((c, i) => {
      const el = c as HTMLElement;
      const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best !== lastCenter.current) {
      if (lastCenter.current !== -1) {
        try {
          navigator.vibrate?.(8);
        } catch {
          /* ignorat */
        }
      }
      lastCenter.current = best;
    }
  };

  return createPortal(
    <TestimonyEnrichProvider value={enrich}>
    <div className="fixed inset-0 z-[9992] flex items-end justify-center" role="dialog" aria-modal="true">
      <button type="button" aria-label={t.close} onClick={onClose} className={`absolute inset-0 h-full w-full cursor-default ${GLOW[variant] !== undefined && variant !== 'cover' ? 'bg-black/25 backdrop-blur-2xl dark:bg-black/45' : 'bg-black/60 backdrop-blur-sm'} ${fx !== 'none' ? 'mini-sheet-back' : ''}`} />
      <div className="relative w-full max-w-md" style={{ transform: `translateY(${drag.dy}px)`, transition: drag.dragging ? 'none' : 'transform 0.25s ease' }}>
      <div
        className={`relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-3xl border shadow-2xl ${fit ? 'h-[94svh]' : ''} ${pal.panel} ${pal.forced ? 'force-white-text' : ''} ${fx !== 'none' ? `mini-sheet-fx-${fx}` : ''}`}
      >
        {GLOW[variant] !== undefined && track.imageUrl && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <Image src={track.imageUrl} alt="" fill sizes="448px" className="scale-150 object-cover blur-3xl" style={{ opacity: GLOW[variant] }} />
            {variant === 'cover' && <span className="absolute inset-0 bg-black/55" />}
          </div>
        )}
        {/* Zona de sus si ✕ raman mereu la vedere, chiar daca derulezi lista. Glisarea in jos din mijloc inchide fereastra. */}
        <div
          {...drag.handlers}
          className="absolute inset-x-12 top-0 z-20 flex h-10 cursor-grab touch-none justify-center pt-2"
          aria-hidden="true"
        >
          <div className="h-1 w-10 rounded-full bg-current opacity-30" />
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="absolute right-2 top-2 z-30 h-10 w-10 rounded-full bg-black/35 text-lg text-white backdrop-blur-md" style={{ minHeight: 0, minWidth: 0 }}>✕</button>
        {/* „Aura 02": butonul spre marturia scrisa sta in colt, langa ✕, ca sa faca loc pe ecran. */}
        {aura2 && <div className="absolute left-2 top-2 z-30">{openLink('!h-10 !w-10 border-transparent bg-black/35 !text-white backdrop-blur-md')}</div>}
        {/* „Deck": antetul mic si bara de capitole raman fixe sus. */}
        {(deck || mix) && (
          <div className="relative z-10 shrink-0 px-4 pb-1 pt-11" data-testid="deck-top">
            {header}
            {deck && chapters.length > 1 && <ChapterChips chapters={chapters} shown={shownCh} playing={curChapterId} onPick={setPickCh} pal={pal} />}
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scroller}
          className={`scrollbar-hide relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]           ${variant === 'poster' || deck || mix ? 'pt-2' : aura2 ? 'pt-7' : 'pt-12'}`}
          style={{ scrollbarWidth: 'none' }}
        >
                    <div ref={fitRef} className="flow-root">
          {!deck && !mix && header}
          {!pinned && seekBlock}
          {!pinned && transport}
          {!pinned && speedChip && <div className="mt-1 flex justify-center">{speedChip}</div>}

          {(variant === 'clear' || clear00) && s.list.length > 1 && (
            <div className="mt-4 grid grid-cols-2 gap-2" data-testid="prevnext">
              {([-1, 1] as const).map((d) => {
                const i = s.listIndex + d;
                const x = s.list[i];
                const label = d < 0 ? t.prev : t.next;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!x}
                    onClick={() => (d < 0 ? void hub.prev() : void hub.next())}
                    className={`min-w-0 rounded-xl border px-3 py-2 text-left disabled:opacity-35 ${pal.line}`}
                    style={{ minHeight: 0 }}
                  >
                    <span className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${pal.soft}`}>{d < 0 ? `‹ ${label}` : `${label} ›`}</span>
                    <span className={`mt-0.5 block truncate text-xs ${pal.ink}`}>
                      {x ? `${x.chapterId ? String(x.num ?? 0).padStart(2, '0') : i + 1} · ${titleOf({ ...x, lang })}` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {ui.sleepTimer && (
            <div className="mt-5">
              <p className={`mb-2 font-cinzel text-[11px] font-semibold uppercase tracking-[0.18em] ${pal.soft}`}>{t.sleep}</p>
              <div className="flex flex-wrap gap-2">
                {[null, 15, 30, 45, 60, 'end' as const].map((m) => {
                  const active = m === null ? s.sleep === null : m === 'end' ? s.sleep === 'end' : typeof s.sleep === 'number' && s.sleep > Date.now() && Math.abs(s.sleep - Date.now() - m * 60000) < 5 * 60000;
                  return (
                    <button
                      key={String(m)}
                      type="button"
                      onClick={() => hub.setSleep(m)}
                      className={`rounded-full border px-3 py-1.5 text-xs ${active ? `border-transparent ${pal.primary}` : `${pal.line} ${pal.ink}`}`}
                      style={{ minHeight: 0 }}
                    >
                      {m === null ? t.off : m === 'end' ? t.end : `${m} ${t.min}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {ui.offlineAudio && (
            <button
              type="button"
              disabled={offline === 'busy'}
              onClick={async () => {
                if (offline === 'saved') {
                  await hub.removeOffline(track.audioSlug ?? track.slug, lang);
                  setOffline('idle');
                  return;
                }
                setOffline('busy');
                setOffline((await hub.saveOffline(track.audioSlug ?? track.slug, lang)) ? 'saved' : 'idle');
              }}
              className={`mt-5 w-full rounded-2xl border px-3 py-2.5 text-sm ${pal.line} ${pal.ink}`}
            >
              {offline === 'saved' ? `✓ ${t.offlineOn}` : offline === 'busy' ? '…' : t.offline}
            </button>
          )}

          {ui.queue && !fullList ? (
            <>
              {s.list.length > 0 &&
                section(
                  windowHeading,
                  listWindow(s).flatMap(({ track: x, index }, k, arr) => {
                    const prev = k > 0 ? arr[k - 1].track : undefined;
                    const nodes: React.ReactNode[] = [];
                    // Cand lista trece intr-un alt capitol, se vede clar unde incepe.
                    if (x.chapterId && prev?.chapterId !== x.chapterId) {
                      nodes.push(
                        <li key={`wch-${x.chapterId}-${index}`} className={`flex items-center gap-2 px-1 pb-0.5 pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] ${pal.soft}`} aria-hidden="true">
                          <span className="truncate">{chapterShort(x.chapter || sectionNames[x.chapterId])}</span>
                          <span className="h-px flex-1 bg-current opacity-25" />
                        </li>,
                      );
                    }
                    nodes.push(
                      <Row
                        key={`${x.slug}-${index}`}
                        n={index + 1}
                        label={x.chapterId ? String(x.num ?? 0).padStart(2, '0') : undefined}
                        track={x}
                        active={index === s.listIndex}
                        title={titleOf({ ...x, lang })}
                        category={x.table === 'testimonies' ? TESTIMONIES[lang] : catOf(x)}
                        dur={durOf(x)}
                        lang={lang}
                        pal={pal}
                        onPlay={() => (index === s.listIndex ? hub.toggle() : void hub.playFrom(s.listId, s.list, index))}
                        onRemove={s.listId === 'custom' && index !== s.listIndex ? () => hub.removeFromQueue(index) : undefined}
                      />,
                    );
                    return nodes;
                  }),
                  'queue',
                )}
            </>
          ) : (
            // Fara „Hörliste": sus apare lista care ruleaza acum, intreaga si structurata (capitole, numere, durate).
            s.list.length > 0 && (
              <>
                {thumb && !showAll
                  ? section(
                      t.upNext,
                      s.list.slice(Math.max(0, s.listIndex), s.listIndex + 4).map((x, k) => {
                        const i = Math.max(0, s.listIndex) + k;
                        return (
                          <Row
                            key={`${x.slug}-${i}`}
                            n={i + 1}
                            label={x.chapterId ? pad2(x.num) : undefined}
                            track={x}
                            active={i === s.listIndex}
                            title={titleOf({ ...x, lang })}
                            category={x.table === 'testimonies' ? TESTIMONIES[lang] : catOf(x)}
                            dur={durOf(x)}
                            lang={lang}
                            pal={pal}
                            onPlay={() => (i === s.listIndex ? hub.toggle() : void hub.playFrom(s.listId, s.list, i, s.listTitle))}
                          />
                        );
                      }),
                      'next',
                    )
                  : aura && !showAll
                    ? (
                      <section className={aura2 ? 'mt-3' : mix ? 'mt-4' : 'mt-5'} data-testid="aura-carousel">
                        {chapters.length > 1 && <ChapterChips chapters={chapters} shown={shownCh} playing={curChapterId} onPick={setPickCh} pal={pal} />}
                        {mix && (
                          <div className="mt-5">
                            <h3 className={`flex items-center gap-3 font-cinzel text-xs font-semibold uppercase tracking-[0.2em] ${pal.ink}`}>
                              <span className="truncate">{activeHeading}</span>
                              <span className="h-px flex-1 bg-current opacity-15" aria-hidden="true" />
                            </h3>
                            {chapters.find((c) => c.id === shownCh) && (
                              <p className={`font-mont mt-1 text-[10px] font-medium uppercase tracking-[0.22em] ${pal.soft}`} data-testid="section-sub">{chapters.find((c) => c.id === shownCh)?.name.toUpperCase()}</p>
                            )}
                          </div>
                        )}
                        <ul
                          ref={carousel}
                          onScroll={onCarouselScroll}
                          className={`scrollbar-hide -mx-4 flex gap-3 overflow-x-auto px-4 ${fit ? 'snap-x snap-mandatory overscroll-x-contain' : 'snap-x'} ${mix ? 'mt-3 items-end pb-3 pt-3' : aura2 ? 'mt-2 pb-1 pt-2' : 'mt-3 pb-1'}`}
                          style={{ scrollbarWidth: 'none', touchAction: 'pan-x pan-y' }}
                        >
                          {s.list.map((x, i) => ({ x, i })).filter(({ x, i }) => (chapters.length > 1 ? x.chapterId === shownCh : Math.abs(i - s.listIndex) <= 25)).map(({ x, i }) => (
                            <TrackCard
                              key={`${x.slug}-${i}`}
                              track={x}
                              active={i === s.listIndex}
                              now={i === s.listIndex && s.playing}
                              label={x.chapterId ? pad2(x.num) : String(i + 1)}
                              title={titleOf({ ...x, lang })}
                              pal={pal}
                              size={mix ? (fit ? fitPx : 124) : aura2 ? (variant === 'aura3' ? 104 : Math.max(84, Math.min(104, auraCover))) : 112}
                              ring={aura2 || mix ? 'ring-black/70 dark:ring-white/80' : 'ring-white/80'}
                              emph={mix ? true : aura2 ? 'soft' : false}
                              onPlay={() => (i === s.listIndex ? hub.toggle() : void hub.playFrom(s.listId, s.list, i, s.listTitle))}
                            />
                          ))}
                        </ul>
                      </section>
                    )
                    : section(
                        activeHeading,
                        rowsOf(
                          s.list,
                          (_x, i) => i === s.listIndex,
                          (i) => (i === s.listIndex ? hub.toggle() : void hub.playFrom(s.listId, s.list, i, s.listTitle)),
                          undefined,
                          variant === 'clear' || aura || thumb ? { mode: 'accordion' } : deck && chapters.length > 1 ? { mode: 'single', chapter: shownCh } : undefined,
                        ),
                        'active',
                        s.list.length > 1 ? sumOf(s.list) : null,
                        deck2 ? chapters.find((c) => c.id === shownCh)?.name.toUpperCase() : undefined,
                      )}
                {toggleAll}
              </>
            )
          )}

          {catalog && catalog.recommended.length > 0 && !hideExtras && !hideActive('rec', catalog.recommended) &&
            section(
              t.recommended,
              rowsOf(catalog.recommended, (x) => x.slug === track.slug, (i) => playIn('rec', catalog.recommended, i, t.recommended)),
              'rec',
              sumOf(catalog.recommended),
            )}

          {latest.length > 0 && !hideExtras && !hideActive('latest', latest) &&
            section(
              t.latest,
              rowsOf(latest, (x) => x.slug === track.slug, (i) => playIn('latest', latest, i, t.latest)),
              'latest',
              sumOf(latest),
            )}

          {catalog?.series.map((g) => {
            if (hideExtras || hideActive(`series:${g.series.id}`, g.tracks)) return null;
            const heading = `${t.series}: ${seriesTitle(g.series) || '…'}`;
            return section(heading, rowsOf(g.tracks, (x) => x.slug === track.slug, (i) => playIn(`series:${g.series.id}`, g.tracks, i, heading)), `series-${g.series.id}`, sumOf(g.tracks));
          })}

          {/* Marturiile fiecarei rubrici, direct cu Play, grupate pe capitole si numerotate „00, 01...” in fiecare capitol. */}
          {rubrics.map((r) => {
            const list = groups?.[r.id] ?? [];
            if (hideExtras || list.length === 0 || hideActive(`tests:${r.id}`, list)) return null;
            const heading = `${TESTIMONIES[lang]}: ${r.name || '…'}`;
            return section(heading, rowsOf(list, (x) => x.slug === track.slug, (i) => playIn(`tests:${r.id}`, list, i, heading)), `testimonies-${r.id}`, sumOf(list));
          })}

          {/* Pana se incarca marturiile (sau daca rubricile n-au niciuna), ramane lista de rubrici, ca pana acum. */}
          {!hideExtras && rubrics.length > 0 &&
            (groups === null || rubrics.every((r) => (groups[r.id] ?? []).length === 0)) &&
            section(
              TESTIMONIES[lang],
              rubrics.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/marturii/${r.slug}`}
                    replace
                    onClick={() => { backCloseLeavingByLink(); onClose(); }}
                    className={`flex items-center gap-3 rounded-2xl border p-2 ${pal.idleRow}`}
                    style={{ minHeight: 0 }}
                  >
                    <Cover src={r.imageUrl} size={46} radius={10} />
                    <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${pal.ink}`}>{r.name || '\u00a0'}</span>
                    <span className={`shrink-0 pr-1 text-lg ${pal.soft}`} aria-hidden="true">›</span>
                  </Link>
                </li>
              )),
              'testimonies',
            )}



          {!aura && stopBtn}
          </div>
        </div>
        </div>
        {/* „Clar" / „Deck" / „Aura" / „Degetul mare": comenzile stau fixe jos, in raza degetului, oricat ai derula lista. */}
        {pinned && (
          <div className={`relative z-10 shrink-0 border-t px-4 ${deck2 || mix ? 'pb-[calc(env(safe-area-inset-bottom,0px)+22px)] pt-5' : aura2 ? 'pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-3' : 'pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-2'} ${pal.line} ${mix ? 'bg-white/55 backdrop-blur-xl dark:bg-black/35' : 'bg-inherit'}`} data-testid="pinned-controls">
            {variant === 'clear' && <p className={`font-mont mb-1 truncate text-xs font-semibold ${pal.ink}`}>{title}</p>}
            {seekBlock}
            {transport}
          </div>
        )}
      </div>
      </div>
    </div>
    </TestimonyEnrichProvider>,
    document.body,
  );
}
