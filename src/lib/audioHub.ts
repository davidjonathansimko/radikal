'use client';

// Centrul audio al aplicatiei. Regula de baza: UN SINGUR sunet odata.
//  - „Playerul mic" = ascultarea simpla (butonul Play din articol, „Jetzt hören", lista de asteptare).
//  - „Play Blog" (modalul dinamic) este separat: cat timp e deschis, playerul mic se opreste din redat si isi
//    reia locul cand modalul se inchide (vezi `beginExternal` / `endExternal`).
// Totul se activeaza din admin (vezi `uiSettings`); fara ele, nimic din asta nu ruleaza.

import { useSyncExternalStore } from 'react';
import { getUiSettingsSync } from '@/lib/uiSettings';
import { markReadHref } from '@/lib/readState';
import { canListen, blockedListen } from '@/lib/listenGate';
import { wideArtwork, ARTWORK_SIZE } from '@/lib/mediaArtwork';
import { loadSpeechText, buildSpeechUrl } from '@/lib/blogSpeech';
import { fetchCatalog } from '@/lib/audioCatalog';
import { applyVoiceFx, voiceFxEngaged, voiceFxFor, voiceFxState, warmVoiceFx } from '@/lib/voiceFx';
import { LoopMusic } from '@/lib/loopMusic';

export type HubLang = 'de' | 'en' | 'ru' | 'ro';
/** Ce se intampla cand se termina o piesa: `continue` = urmatoarea din lista (daca mai e), `repeat` = aceeasi piesa. (`stop` ramane doar pentru valorile vechi.) */
export type HubMode = 'stop' | 'continue' | 'repeat';

/** Lista de ascultare (din admin) e activa doar daca e pornita si are elemente. */
export const queueOn = (setting: boolean, queue: unknown[]) => setting && queue.length > 0;

export interface HubTrack {
  /** Cheia sub care se tine locul ramas si identitatea in lista (include prefixul rubricii). */
  slug: string;
  /** Slug-ul pentru fisierul pregenerat (`/api/blog-audio`). */
  audioSlug?: string;
  /** Limba in care este incarcat audio-ul acum. */
  lang: string;
  /** Titlul original (romana); cele traduse sunt in `titles`. */
  title: string;
  titles?: Partial<Record<HubLang, string>>;
  categoryIds?: string[];
  href: string;
  imageUrl?: string | null;
  /** Doar `blog_posts` si `testimonies` pot fi construite din text (daca nu exista audio pregenerat). */
  table?: 'blog_posts' | 'testimonies';
  rawSlug?: string;
  /** Piesa din lista in care a fost pusa: capitolul ei (rubrica din cuprins) si numarul in capitol, de la 0. */
  chapter?: string;
  chapterId?: string;
  num?: number;
}

/** Playerul inchis cu X: ce era, ca o mica „ureche” (R.) pe margine sa-l poata readuce. */
export interface ClosedPlayer {
  track: HubTrack;
  list: HubTrack[];
  listIndex: number;
  listId: string;
  listTitle: string;
}

export interface HubState {
  track: HubTrack | null;
  /** 'page' = pornit de ascultarea simpla din articol; 'hub' = pornit de playerul mic. */
  origin: 'page' | 'hub' | null;
  playing: boolean;
  position: number;
  duration: number;
  /** Pagina care a pornit audio-ul nu mai exista: playerul mic il preia. */
  background: boolean;
  /** Piesa e afisata, dar nu are inca sunet incarcat (dupa repornirea aplicatiei sau dupa schimbarea limbii). */
  restored: boolean;
  loading: boolean;
  buildPct: number;
  queue: HubTrack[];
  /** Lista activa („Hörliste"): ce se asculta acum, in ordine. Nu se consuma: next / previous se misca in ea. `queue` e lista ta personalizata. */
  list: HubTrack[];
  /** Pozitia piesei curente in `list` (-1 = niciuna). */
  listIndex: number;
  /** `single` = un singur articol; `custom` = lista ta; altfel o rubrica / un capitol / o sectiune. */
  listId: string;
  /** Ultima miscare in lista a fost inapoi (fereastra de 3 randuri se aseaza dupa ea). */
  listBack: boolean;
  /** Ultima piesa din lista s-a terminat: playerul ramane, cu „Replay". */
  ended: boolean;
  /** Pauza scurta (2 s) intre doua piese din lista. */
  gap: boolean;
  /** Titlul listei active (de ex. rubrica din Zeugnisse). */
  listTitle: string;
  /** Playerul inchis cu X (pentru „urechea” care il readuce). */
  closed: ClosedPlayer | null;  /** Momentul (ms) la care se opreste somnul, sau `'end'` = la sfarsitul blogului. */
  sleep: number | 'end' | null;
  /** Titlul si categoria in limba cititorului (le completeaza `AudioHubSync`). */
  display: { title: string; category: string; image?: string | null } | null;
  /** Play Blog (modalul) este deschis. */
  external: boolean;
  /** Audio-ul nu a putut fi pornit (nu exista fisier si nici text din care sa se construiasca). */
  error: boolean;
  /** Eroarea e „marturia nu are inca voce in limba aleasa" (nu o defectiune). */
  missing: boolean;
  /** Blogurile ascultate inainte de cel curent (pentru „anteriorul"). */
  history: HubTrack[];
  mode: HubMode;
  /** Viteza de redare aleasa de cititor (0,85 - 1,25), cand optiunea e pornita din admin. */
  rate: number;
  /** Creste cand o pagina cere deschiderea mare a playerului (cititorul a apasat Play la o rubrica / un capitol / o marturie / un blog). */
  expand: number;
}

const QUEUE_KEY = 'radikalAudioQueue';
const RATE_KEY = 'radikalAudioRate';
const MODE_KEY = 'radikalAudioMode';
const LAST_KEY = 'radikalAudioLast';
const LIST_KEY = 'radikalAudioList';
const CLOSED_KEY = 'radikalAudioClosed';
const LISTPOS_PREFIX = 'radikalListPos:';
const POS_PREFIX = 'radikalAudioPos:';
const OFFLINE_CACHE = 'radikal-audio-offline';
/** Pauza dintre doua piese dintr-o lista. */
const GAP_MS = 2000;

let audio: HTMLAudioElement | null = null;
let hubLang: string = 'de';
let playToken = 0;
let state: HubState = {
  track: null,
  origin: null,
  playing: false,
  position: 0,
  duration: 0,
  background: false,
  restored: false,
  loading: false,
  buildPct: 0,
  queue: [],
  list: [],
  listIndex: -1,
  listId: 'single',
  listBack: false,
  ended: false,
  gap: false,
  listTitle: '',
  closed: null,
  sleep: null,
  display: null,
  external: false,
  error: false,
  missing: false,
  history: [],
  mode: 'continue',
  rate: 1,
  expand: 0,
};
const listeners = new Set<() => void>();
let sleepTimer: ReturnType<typeof setTimeout> | undefined;
let gapTarget: ListTarget | null = null;
let lastSave = 0;
let queueLoaded = false;
let rateLoaded = false;
/** Vitezele oferite cititorului. */
export const RATES = [0.85, 1, 1.15, 1.25];

/** Un singur element audio pentru toate piesele din player: pe telefon, trecerea la piesa urmatoare cu ecranul stins merge doar asa. */
let shared: HTMLAudioElement | null = null;
function sharedEl(): HTMLAudioElement {
  if (!shared) {
    shared = new Audio();
    shared.preload = 'auto';
  }
  return shared;
}

/** Viteza cu care ruleaza vocea acum (1 daca optiunea e oprita din admin). Fara regenerarea audio-ului: doar `playbackRate`. */
function applyRate(el: HTMLAudioElement): void {
  const r = getUiSettingsSync().playbackSpeed ? state.rate : 1;
  try {
    el.defaultPlaybackRate = r;
    el.playbackRate = r;
  } catch {
    /* ignorat */
  }
}

/** WAV de liniste, mono, de `seconds` secunde (implicit 8 kHz / 8 biti, pentru pauza scurta dintre piese). */
function silenceBytes(seconds: number, rate = 8000, bits: 8 | 16 = 8): Uint8Array {
  const bytesPer = bits / 8;
  const n = rate * seconds * bytesPer;
  const bytes = new Uint8Array(44 + n);
  const dv = new DataView(bytes.buffer);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i);
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + n, true);
  w(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * bytesPer, true);
  dv.setUint16(32, bytesPer, true);
  dv.setUint16(34, bits, true);
  w(36, 'data');
  dv.setUint32(40, n, true);
  // 8 biti fara semn: liniste = 128; 16 biti cu semn: liniste = 0.
  if (bits === 8) bytes.fill(128, 44);
  return bytes;
}

/** 2 secunde de liniste (WAV mic): pauza dintre doua piese se masoara cu sunetul, nu cu un cronometru oprit de telefon. */
let silence: string | null = null;
function silenceUrl(): string {
  if (silence) return silence;
  const bytes = silenceBytes(GAP_MS / 1000);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  silence = `data:audio/wav;base64,${btoa(bin)}`;
  return silence;
}

// ---- „ancora" de sesiune --------------------------------------------------------------------------
// Pe Android, cand elementul vocii se termina / isi schimba sursa cu ecranul blocat, sesiunea audio a paginii ramane o clipa
// fara niciun sunet activ; telefonul o trece in fundal si pornirea piesei urmatoare ramane fara sunet (ruleaza, dar mut).
// O a doua pista, de liniste in bucla, tine sesiunea vie cat timp ruleaza lista, deci voce -> voce nu mai trece printr-un gol.
// Ruleaza DOAR cu ecranul blocat / aplicatia in fundal, iar linistea e la 48 kHz / 16 biti: o pista lenta (8 kHz) alaturi de voce
// poate face ca tot sunetul sa iasa ingust, „ca la telefon".
let anchor: HTMLAudioElement | null = null;
let anchorStop: ReturnType<typeof setTimeout> | undefined;
function anchorSrc(): string {
  try {
    if (typeof URL.createObjectURL === 'function') return URL.createObjectURL(new Blob([silenceBytes(8, 48000, 16) as BlobPart], { type: 'audio/wav' }));
  } catch {
    /* ignorat */
  }
  return silenceUrl();
}
function anchorFollow(): void {
  if (typeof document === 'undefined') return;
  const hidden = document.visibilityState === 'hidden';
  const want = hidden && Boolean(state.track) && !state.external && !state.ended && !state.error && (state.playing || state.loading || state.gap);
  if (want) {
    clearTimeout(anchorStop);
    anchorStop = undefined;
    try {
      if (!anchor) {
        anchor = document.createElement('audio');
        anchor.loop = true;
        anchor.preload = 'auto';
        anchor.src = anchorSrc();
      }
      if (anchor.paused) void anchor.play?.()?.catch(() => {});
    } catch {
      /* ignorat */
    }
  } else if (anchor && !anchor.paused && !anchorStop) {
    // Intre doua piese starea trece o clipa prin „oprit": ancora se opreste doar daca ramane asa (la revenirea pe ecran, pe loc).
    anchorStop = setTimeout(
      () => {
        anchorStop = undefined;
        try {
          anchor?.pause();
        } catch {
          /* ignorat */
        }
      },
      hidden ? 2500 : 0,
    );
  }
}

interface ListTarget {
  id: string;
  tracks: HubTrack[];
  index: number;
  title: string;
}

type Bound = HTMLAudioElement & { __hubUnbind?: () => void };

function emit(patch: Partial<HubState>) {
  state = { ...state, ...patch };
  anchorFollow();
  listeners.forEach((l) => l());
}

function loadQueue() {
  if (queueLoaded || typeof window === 'undefined') return;
  queueLoaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    if (Array.isArray(raw)) state = { ...state, queue: raw.filter((x) => x && typeof x.slug === 'string' && typeof x.href === 'string') };
    const m = localStorage.getItem(MODE_KEY);
    state = { ...state, mode: m === 'repeat' ? 'repeat' : 'continue' };
  } catch {
    /* ignorat */
  }
}

/** Urmatoarea piesa: din lista activa; de la un articol singur, lista ta personalizata (daca ai pus ceva in ea). */
function nextTarget(): ListTarget | null {
  if (state.listIndex < state.list.length - 1) return { id: state.listId, tracks: state.list, index: state.listIndex + 1, title: state.listTitle };
  if (state.listId === 'single' && state.queue.length > 0) return { id: 'custom', tracks: state.queue, index: 0, title: '' };
  return null;
}

/** Anteriorul / urmatorul exista? Doar in lista activa: un articol singur nu are nici anterior, nici urmator. */
export function getNav(s: HubState): { hasNext: boolean; hasPrev: boolean } {
  const hasNext = s.listIndex < s.list.length - 1 || (s.listId === 'single' && s.queue.length > 0);
  return { hasNext, hasPrev: s.listIndex > 0 };
}

/** Cele (cel mult) 3 randuri din „Hörliste": spre inainte piesa curenta e prima, spre inapoi e ultima; la capete se opreste. */
export function listWindow(s: Pick<HubState, 'list' | 'listIndex' | 'listBack'>, size = 3): { track: HubTrack; index: number }[] {
  const n = s.list.length;
  if (n === 0) return [];
  const i = Math.min(n - 1, Math.max(0, s.listIndex));
  const start = s.listBack ? Math.max(0, Math.min(i - (size - 1), n - size)) : Math.max(0, Math.min(i, n - size));
  return s.list.slice(start, start + size).map((track, k) => ({ track, index: start + k }));
}

function readListPos(id: string): { slug: string; ratio: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(`${LISTPOS_PREFIX}${id}`) || 'null') as { slug?: string; ratio?: number } | null;
    return v && typeof v.slug === 'string' && typeof v.ratio === 'number' ? { slug: v.slug, ratio: v.ratio } : null;
  } catch {
    return null;
  }
}

function writeListPos(id: string, slug: string | null, ratio = 0) {
  if (id === 'single') return;
  try {
    if (slug === null) localStorage.removeItem(`${LISTPOS_PREFIX}${id}`);
    else localStorage.setItem(`${LISTPOS_PREFIX}${id}`, JSON.stringify({ slug, ratio }));
  } catch {
    /* ignorat */
  }
}

/** Doar piesa curenta isi tine locul ramas: cand treci la alta, cea veche reincepe de la inceput. */
function clearSavedPosition(t: HubTrack) {
  try {
    localStorage.removeItem(`${POS_PREFIX}${t.slug}:${t.lang}`);
  } catch {
    /* ignorat */
  }
}

function persistListCtx() {
  try {
    if (state.list.length === 0) localStorage.removeItem(LIST_KEY);
    else localStorage.setItem(LIST_KEY, JSON.stringify({ id: state.listId, title: state.listTitle, tracks: state.list.slice(0, 120), index: state.listIndex, back: state.listBack }));
  } catch {
    /* ignorat */
  }
}

/** Anuleaza pauza dintre piese (daca era una). */
function clearGap() {
  gapTarget = null;
  if (state.gap) emit({ gap: false });
}

function ensureCatalog() {
  warmVoiceFx();
  if (getUiSettingsSync().miniPlayerSheet === 'classic') return;
  void fetchCatalog().then(() => {
    emit({});
    applyMediaSession();
  });
}

function persistQueue() {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(state.queue));
  } catch {
    /* ignorat */
  }
}

/** Locul ramas (0..1) pentru un blog in limba data, sau 0. */
export function getSavedRatio(slug: string, lang: string): number {
  try {
    const v = Number(localStorage.getItem(`${POS_PREFIX}${slug}:${lang}`));
    return Number.isFinite(v) && v > 0.01 && v < 0.97 ? v : 0;
  } catch {
    return 0;
  }
}

function savePosition(force = false) {
  if (!audio || !state.track || gapTarget) return;
  const ui = getUiSettingsSync();
  if (!ui.resumePos && ui.miniPlayer === 'off') return;
  const d = audio.duration;
  if (!Number.isFinite(d) || d <= 0) return;
  const now = Date.now();
  if (!force && now - lastSave < 4000) return;
  lastSave = now;
  try {
    const ratio = audio.currentTime / d;
    const t = state.track;
    // Ascultata aproape pana la capat: se bifeaza in cuprins (doar la Zeugnisse, cand progresul pe capitole e pornit din admin).
    if (ratio >= 0.9 && ui.chapterProgress && t.table === 'testimonies') markReadHref(t.href);
    if (ratio >= 0.97) {
      localStorage.removeItem(`${POS_PREFIX}${t.slug}:${t.lang}`);
      localStorage.removeItem(LAST_KEY);
    } else {
      localStorage.setItem(`${POS_PREFIX}${t.slug}:${t.lang}`, String(ratio));
      // Pentru „reintru in aplicatie si playerul mic e unde l-am lasat".
      if (state.origin !== null && ui.miniPlayer !== 'off') localStorage.setItem(LAST_KEY, JSON.stringify({ track: t, ratio }));
      writeContinue(t, ratio);
      // Lista (capitol / rubrica) tine minte ultima piesa si locul ei: „Ascultă capitolul" continua de acolo.
      if (state.listIndex >= 0 && state.list[state.listIndex]?.slug === t.slug) writeListPos(state.listId, t.slug, ratio);
    }
  } catch {
    /* ignorat */
  }
}

// ---- „Continua de unde ai ramas" ---------------------------------------------------------------------
const CONTINUE_KEY = 'radikalContinue';
const CONTINUE_LIST_KEY = 'radikalContinueList';
const CONTINUE_TTL = 14 * 24 * 3600 * 1000;
let continueListFor = '';

export interface ContinueRecord {
  track: HubTrack;
  ratio: number;
  list: HubTrack[];
  listIndex: number;
  listId: string;
  listTitle: string;
}

function writeContinue(t: HubTrack, ratio: number): void {
  if (typeof window === 'undefined' || state.origin === null) return;
  try {
    const listKey = `${state.listId}|${state.list.length}|${state.list[0]?.slug ?? ''}`;
    if (continueListFor !== listKey) {
      localStorage.setItem(CONTINUE_LIST_KEY, JSON.stringify(state.list.slice(0, 400)));
      continueListFor = listKey;
    }
    localStorage.setItem(CONTINUE_KEY, JSON.stringify({ track: t, ratio, listIndex: state.listIndex, listId: state.listId, listTitle: state.listTitle, at: Date.now() }));
    window.dispatchEvent(new Event('radikal-continue'));
  } catch {
    /* ignorat */
  }
}

function clearContinue(): void {
  try {
    localStorage.removeItem(CONTINUE_KEY);
    localStorage.removeItem(CONTINUE_LIST_KEY);
    continueListFor = '';
    window.dispatchEvent(new Event('radikal-continue'));
  } catch {
    /* ignorat */
  }
}

// ---- Media Session (notificare, ecran de blocare) ---------------------------------------------------
function applyMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !state.track || state.external) return;
  const t = state.track;
  // Titlul in limba cititorului; pana e gata, ramane cel de pana acum (nu apare o clipa titlul brut, in alta limba).
  const localized = state.display?.title || t.titles?.[hubLang as HubLang] || (hubLang === 'ro' ? t.title : '');
  const title = localized || t.title;
  const hold = !localized && Boolean(navigator.mediaSession?.metadata);
  const album = state.display?.category || 'Radikale Bibellehre';
  const image = state.display?.image || t.imageUrl;
  const set = (art: { src: string; sizes: string; type: string }[]) => {
    try {
      // „RADIKAL." in fata titlului: pe ecranul de blocare, linia scurta („Dieses Smartphone") arata doar titlul, deci se vede din ce aplicatie e.
      navigator.mediaSession.metadata = new MediaMetadata({ title: `RADIKAL. · ${title}`, artist: album, album: 'RADIKAL.', artwork: art });
    } catch {
      /* ignorat */
    }
  };
  if (!hold) {
    set(image ? [{ src: image, sizes: '512x512', type: 'image/jpeg' }] : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }]);
    if (image) {
      void wideArtwork(image).then((d) => {
        if (d && state.track === t && !state.external) set([{ src: d, sizes: ARTWORK_SIZE, type: 'image/jpeg' }]);
      });
    }
  }
  try {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => hub.toggle(true));
    ms.setActionHandler('pause', () => hub.toggle(false));
    ms.setActionHandler('stop', () => hub.stop());
    ms.setActionHandler('seekbackward', () => hub.seekBy(-15));
    ms.setActionHandler('seekforward', () => hub.seekBy(30));
    ms.setActionHandler('seekto', (d) => typeof d.seekTime === 'number' && hub.seek(d.seekTime));
    const nav = getNav(state);
    ms.setActionHandler('nexttrack', nav.hasNext ? () => void hub.next() : null);
    ms.setActionHandler('previoustrack', nav.hasPrev ? () => void hub.prev() : null);
  } catch {
    /* ignorat */
  }
}

// ---- Evenimentele elementului audio -----------------------------------------------------------------
let lastPosPush = 0;
/** Ecranul de blocare / notificarea arata durata si locul real si pot fi trase cu degetul (`seekto`). */
function pushPosition(a: HTMLAudioElement, force = false): void {
  const now = Date.now();
  if (!force && now - lastPosPush < 1000) return;
  lastPosPush = now;
  try {
    const d = a.duration;
    if (Number.isFinite(d) && d > 0) {
      navigator.mediaSession.setPositionState({ duration: d, position: Math.min(d, Math.max(0, a.currentTime || 0)), playbackRate: a.playbackRate || 1 });
    }
  } catch {
    /* ignorat */
  }
}

const LOG_KEY = 'radikalAudioLog';
/** Jurnal scurt (ultimele 120 de evenimente audio), ca sa se poata vedea din admin ce s-a intamplat cu ecranul blocat. */
export function audioLog(ev: string, el?: HTMLAudioElement | null): void {
  if (typeof window === 'undefined') return;
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]') as string[];
    const vis = document.visibilityState === 'hidden' ? 'ecran-blocat/fundal' : 'vizibil';
    const info = el ? ` t=${el.currentTime.toFixed(1)}/${Number.isFinite(el.duration) ? el.duration.toFixed(0) : '?'} ${el.paused ? 'pauza' : 'canta'}` : '';
    list.push(`${new Date().toLocaleTimeString('de-DE')} ${ev} [${vis}] ${state.track?.slug ?? '-'}${info}`);
    localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-120)));
  } catch {
    /* ignorat */
  }
}

/** Dupa pornirea unei piese, la 3 s si la 9 s se scrie in jurnal starea reala a elementului (volum, mut, buffer, ancora): arata de ce nu se aude ceva. */
let diagTimers: ReturnType<typeof setTimeout>[] = [];
function clearDiag(): void {
  diagTimers.forEach(clearTimeout);
  diagTimers = [];
}
function audioDiag(el: HTMLAudioElement, token: number): void {
  clearDiag();
  diagTimers = [3000, 9000].map((ms) =>
    setTimeout(() => {
      if (token !== playToken) return;
      let ms2 = '-';
      try {
        ms2 = navigator.mediaSession.playbackState;
      } catch {
        /* ignorat */
      }
      audioLog(`diag+${ms / 1000}s vol=${el.volume} mut=${el.muted} ready=${el.readyState} net=${el.networkState} ancora=${anchor && !anchor.paused ? 'canta' : 'oprita'} ms=${ms2} fx=${voiceFxState(el)} muz=${LoopMusic.debug()}`, el);
    }, ms),
  );
}

function bind(a: HTMLAudioElement) {
  const logEvents = ['play', 'pause', 'ended', 'waiting', 'stalled', 'error', 'suspend', 'emptied'] as const;
  const logIt = (e?: Event) => audioLog(e?.type ?? 'event', a);
  logEvents.forEach((n) => a.addEventListener(n, logIt));
  const sync = (touchSession = true) => {
    // In pauza dintre piese (liniste) se afiseaza in continuare piesa terminata, nu clipul de liniste.
    if (gapTarget) return;
    emit({ position: a.currentTime || 0, duration: Number.isFinite(a.duration) ? a.duration : 0, playing: !a.paused && !a.ended });
    if (!touchSession) return;
    try {
      navigator.mediaSession.playbackState = a.paused || a.ended ? 'paused' : 'playing';
    } catch {
      /* ignorat */
    }
    pushPosition(a, true);
  };
  // Cu ecranul blocat piesa urmatoare porneste inainte ca cea curenta sa se termine (ultimele ~0,3 s sunt liniste): elementul nu trece
  // prin „pauza / ended", deci sesiunea audio a telefonului nu ramane nicio clipa goala.
  let handedOff = false;
  // Pauza scurta (2 s) intre piese: sursa devine linistea de 2 s, apoi porneste urmatoarea (`onEnded` o continua).
  const startGap = (target: ListTarget) => {
    gapTarget = target;
    emit({ gap: true });
    try {
      a.defaultPlaybackRate = 1;
      a.playbackRate = 1;
    } catch {
      /* ignorat */
    }
    a.src = silenceUrl();
    void a.play().catch(() => {
      // Fara sunet de liniste (redare blocata), trecem direct la urmatoarea.
      const t = gapTarget;
      gapTarget = null;
      emit({ gap: false });
      if (t) void hub.playFrom(t.id, t.tracks, t.index, t.title);
    });
  };
  const onTime = () => {
    if (gapTarget) return;
    emit({ position: a.currentTime || 0, duration: Number.isFinite(a.duration) ? a.duration : 0 });
    savePosition();
    pushPosition(a);
    if (handedOff || document.visibilityState !== 'hidden' || a.paused) return;
    const d = a.duration;
    if (!Number.isFinite(d) || d < 4 || d - a.currentTime > 0.35) return;
    if (state.sleep === 'end' || (getUiSettingsSync().miniPlayerSheet !== 'classic' && state.mode === 'repeat')) return;
    const target = nextTarget();
    const next = target?.tracks[target.index];
    if (!target || !next || !urlCache.has(urlKey(next, hubLang))) return;
    handedOff = true;
    savePosition(true);
    writeListPos(target.id, next.slug, 0);
    // Optional (admin): si cu ecranul blocat piesele au aceeasi pauza de 2 s ca pe ecran deschis.
    if (getUiSettingsSync().lockedGap) {
      audioLog('pauza-ecran-blocat', a);
      startGap(target);
      return;
    }
    audioLog('predare-inainte-de-sfarsit', a);
    void hub.playFrom(target.id, target.tracks, target.index, target.title);
  };
  const onPause = () => {
    if (gapTarget) return;
    savePosition(true);
    sync();
  };
  const onEnded = () => {
    // Se termina cele 2 secunde de liniste: urmatoarea piesa porneste pe acelasi element (merge si cu ecranul stins).
    if (gapTarget) {
      const t = gapTarget;
      gapTarget = null;
      emit({ gap: false });
      void hub.playFrom(t.id, t.tracks, t.index, t.title);
      return;
    }
    savePosition(true);
    try {
      localStorage.removeItem(LAST_KEY);
    } catch {
      /* ignorat */
    }
    if (state.sleep === 'end') {
      emit({ sleep: null, playing: false, ended: true });
      return;
    }
    const ui = getUiSettingsSync();
    if (ui.miniPlayerSheet !== 'classic' && state.mode === 'repeat') {
      a.currentTime = 0;
      void a.play().catch(() => {});
      return;
    }
    const target = nextTarget();
    if (target) {
      writeListPos(target.id, target.tracks[target.index].slug, 0);
      // Cu ecranul blocat nu mai schimbam sursa de doua ori (mp3 -> liniste -> mp3): telefonul taia sunetul dupa 2-3 cuvinte.
      // Trecem direct la urmatoarea piesa, in acelasi gest sincron, fara pauza de liniste.
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && !ui.lockedGap) {
        audioLog('fara-pauza-ecran-blocat', a);
        void hub.playFrom(target.id, target.tracks, target.index, target.title);
        return;
      }
      startGap(target);
      return;
    }
    // Lista s-a terminat: playerul ramane pe ultima piesa, cu „Replay"; data viitoare lista porneste de la inceput.
    writeListPos(state.listId, null);
    clearContinue();
    emit({ ended: true, playing: false, position: Number.isFinite(a.duration) ? a.duration : state.position });
  };
  a.addEventListener('timeupdate', onTime);
  const onSync = () => sync();
  a.addEventListener('play', onSync);
  a.addEventListener('pause', onPause);
  a.addEventListener('durationchange', onSync);
  a.addEventListener('ended', onEnded);
  // La revenirea in aplicatie (ecran deblocat) afisajul se aliniaza cu ce face de fapt elementul audio.
  const onVisible = () => {
    audioLog(`vizibilitate-${document.visibilityState}`, a);
    anchorFollow();
    if (document.visibilityState === 'visible' && audio === a && !gapTarget) sync();
  };
  document.addEventListener('visibilitychange', onVisible);
  (a as Bound).__hubUnbind = () => {
    logEvents.forEach((n) => a.removeEventListener(n, logIt));
    document.removeEventListener('visibilitychange', onVisible);
    a.removeEventListener('timeupdate', onTime);
    a.removeEventListener('play', onSync);
    a.removeEventListener('pause', onPause);
    a.removeEventListener('durationchange', onSync);
    a.removeEventListener('ended', onEnded);
  };
  // La legare elementul e inca oprit (urmeaza play): nu anuntam „pauza" telefonului in mijlocul schimbului de piese.
  sync(false);
}

function unbind(a: HTMLAudioElement | null) {
  (a as Bound | null)?.__hubUnbind?.();
  if (a) (a as Bound).__hubUnbind = undefined;
}

async function resolveUrl(url: string): Promise<string> {
  if (!getUiSettingsSync().offlineAudio || typeof caches === 'undefined') return url;
  try {
    const c = await caches.open(OFFLINE_CACHE);
    const hit = await c.match(url);
    if (hit) return URL.createObjectURL(await hit.blob());
  } catch {
    /* ignorat */
  }
  return url;
}

function dropAudio(pause = true) {
  if (!audio) return;
  savePosition(true);
  unbind(audio);
  if (pause) audio.pause();
  audio = null;
}

// ---- adrese audio rezolvate dinainte + „liniste de pastrare" ------------------------------------------
const urlCache = new Map<string, string>();
const urlKey = (t: { audioSlug?: string; slug: string; lang?: string }, lang: string) => `${t.audioSlug ?? t.slug}|${lang}`;

/** Adresa fisierului pregenerat pentru o piesa (din memorie, daca a fost deja cerută). */
async function fetchAudioUrl(t: HubTrack): Promise<string | null> {
  const key = urlKey(t, t.lang);
  const hit = urlCache.get(key);
  if (hit) return hit;
  try {
    const r = await fetch(`/api/blog-audio?slug=${encodeURIComponent(t.audioSlug ?? t.slug)}&language=${t.lang}`);
    const d = await r.json();
    if (d?.audioUrl) {
      const url = await resolveUrl(d.audioUrl as string);
      urlCache.set(key, url);
      if (urlCache.size > 40) urlCache.delete(urlCache.keys().next().value as string);
      return url;
    }
  } catch {
    /* cadem pe constructia din text */
  }
  return null;
}

/** Cat ruleaza o piesa, aflam deja adresa urmatoarei: la sfarsit se poate porni pe loc, fara cereri de retea (ecranul poate fi blocat). */
function prefetchNext(): void {
  const nt = nextTarget();
  const tr = nt?.tracks[nt.index];
  if (!tr) return;
  const t: HubTrack = { ...tr, lang: hubLang };
  if (urlCache.has(urlKey(t, t.lang))) return;
  void fetchAudioUrl(t);
}

/** Cat se afla adresa piesei urmatoare, elementul canta liniste in bucla: sesiunea audio a telefonului ramane vie. */
let keepAliveOn = false;
function startKeepAlive(): void {
  const el = sharedEl();
  keepAliveOn = true;
  try {
    el.loop = true;
    el.src = silenceUrl();
    void el.play().catch(() => {});
  } catch {
    /* ignorat */
  }
}
function stopKeepAlive(): void {
  if (!keepAliveOn || !shared) return;
  keepAliveOn = false;
  try {
    shared.loop = false;
    shared.pause();
  } catch {
    /* ignorat */
  }
}

/** Adminul afla (in „Erori din aplicatie", cu contor) ca o marturie nu are inca voce in limba ceruta. O data pe sesiune pentru fiecare. */
function reportMissingAudio(t: HubTrack): void {
  if (typeof window === 'undefined') return;
  const key = `radikalMissingAudio:${t.audioSlug ?? t.slug}|${t.lang}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    /* ignorat */
  }
  void fetch('/api/client-error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `Audio lipsă (${t.lang}): ${t.title || t.slug}`, url: t.href, lang: t.lang }),
  }).catch(() => {});
}

export const hub = {
  getState: () => state,
  getLang: () => hubLang,

  /** Preia un element audio pornit de o pagina (ascultarea simpla din articol). Orice alt sunet in curs se opreste. */
  attach(el: HTMLAudioElement, track: HubTrack, origin: 'page' | 'hub' = 'page') {
    loadQueue();
    if (audio && audio !== el) dropAudio(true);
    audio = el;
    unbind(el);
    bind(el);
    emit({ track, origin, background: origin === 'hub', restored: false, loading: false, buildPct: 0, error: false, missing: false, ended: false, closed: null });
    // Ascultarea simpla din articol: o lista cu un singur element (daca nu face parte din lista activa).
    if (origin === 'page' && !state.list.some((x) => x.slug === track.slug)) {
      emit({ list: [track], listIndex: 0, listId: 'single', listBack: false });
      persistListCtx();
    }
    applyMediaSession();
    ensureCatalog();
    prefetchNext();
  },

  /** Pagina a fost parasita, dar audio-ul continua: playerul mic il preia. */
  markBackground(el: HTMLAudioElement) {
    if (audio === el) {
      emit({ background: true });
      applyMediaSession();
    }
  },

  detach(el: HTMLAudioElement) {
    if (audio !== el) return;
    dropAudio(false);
    emit({ track: null, origin: null, playing: false, position: 0, duration: 0, background: false, restored: false });
  },

  /** Cititorul s-a intors la articolul al carui audio (pornit din pagina) ruleaza in fundal: il oprim, locul ramane salvat. */
  takeBack(slug: string) {
    if (audio && state.track?.slug === slug && state.origin === 'page' && state.background) {
      dropAudio(true);
      emit({ track: null, origin: null, playing: false, position: 0, duration: 0, background: false, restored: false });
    }
  },

  toggle(play?: boolean) {
    if (state.external) return;
    // Cat timp se asteapta cele 2 secunde dintre piese: Play porneste imediat urmatoarea, Pauza opreste lista.
    if (gapTarget) {
      const t = gapTarget;
      if (play !== false && t) {
        gapTarget = null;
        emit({ gap: false });
        void hub.playFrom(t.id, t.tracks, t.index, t.title);
      } else {
        dropAudio(true);
        clearGap();
        emit({ restored: true, playing: false });
      }
      return;
    }
    if (state.restored && state.track) {
      if (play !== false) void hub.playBlog(state.track, { resume: 'force' });
      return;
    }
    if (!audio) return;
    // Piesa s-a terminat: Play = „Replay", de la inceput.
    if (state.ended) {
      if (play === false) return;
      audio.currentTime = 0;
      emit({ ended: false });
      void audio.play().catch(() => {});
      return;
    }
    const want = play ?? audio.paused;
    if (want) void audio.play().catch(() => {});
    else audio.pause();
  },

  seek(t: number) {
    if (audio && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.max(0, Math.min(audio.duration, t));
      if (state.ended && audio.currentTime < audio.duration - 0.5) emit({ ended: false });
      pushPosition(audio, true);
    }
  },

  seekBy(d: number) {
    if (audio) hub.seek(audio.currentTime + d);
  },

  /** Ultimul lucru ascultat (cu lista lui), pastrat 14 zile, pentru cardul „Continua de unde ai ramas". */
  getContinue(): ContinueRecord | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = JSON.parse(localStorage.getItem(CONTINUE_KEY) || 'null') as (Omit<ContinueRecord, 'list'> & { at?: number }) | null;
      if (!raw?.track?.slug || typeof raw.ratio !== 'number' || Date.now() - (raw.at ?? 0) > CONTINUE_TTL) return null;
      const list = (JSON.parse(localStorage.getItem(CONTINUE_LIST_KEY) || '[]') as HubTrack[]).filter((x) => x && typeof x.slug === 'string');
      const ok = list[raw.listIndex]?.slug === raw.track.slug;
      return { track: raw.track, ratio: raw.ratio, list: ok ? list : [raw.track], listIndex: ok ? raw.listIndex : 0, listId: ok ? raw.listId : 'single', listTitle: ok ? raw.listTitle : '' };
    } catch {
      return null;
    }
  },
  /** Reia de unde a ramas, in lista in care era. */
  async resumeContinue(): Promise<void> {
    const c = hub.getContinue();
    if (!c || state.external) return;
    await hub.playBlog({ ...c.track, lang: hubLang }, { startRatio: c.ratio, list: { id: c.listId, tracks: c.list, index: c.listIndex, title: c.listTitle } });
  },

  /** Cere deschiderea mare a playerului (daca optiunea „se deschide mare" e pornita din admin). Se apeleaza din butoanele de Play ale paginilor. */
  requestExpand() {
    if (getUiSettingsSync().autoExpandPlayer) emit({ expand: state.expand + 1 });
  },

  /** Viteza de redare (doar daca optiunea e pornita din admin); se tine minte pe telefon. */
  setRate(r: number) {
    const rate = RATES.includes(r) ? r : 1;
    try {
      localStorage.setItem(RATE_KEY, String(rate));
    } catch {
      /* ignorat */
    }
    emit({ rate });
    if (shared && !gapTarget) applyRate(shared);
  },
  loadRate() {
    if (rateLoaded || typeof window === 'undefined') return;
    rateLoaded = true;
    try {
      const v = Number(localStorage.getItem(RATE_KEY));
      if (RATES.includes(v) && v !== state.rate) emit({ rate: v });
    } catch {
      /* ignorat */
    }
  },

  /** Inchide playerul mic: se opreste sunetul si dispare, dar ramane o mica „ureche” (R.) care il readuce. Lista ta si locul ramas in capitole se pastreaza. */
  stop() {
    ++playToken;
    clearDiag();
    stopKeepAlive();
    dropAudio(true);
    clearGap();
    clearTimeout(sleepTimer);
    const closed: ClosedPlayer | null = state.track
      ? { track: state.track, list: state.list.length ? state.list : [state.track], listIndex: Math.max(0, state.listIndex), listId: state.listId, listTitle: state.listTitle }
      : state.closed;
    try {
      localStorage.removeItem(LAST_KEY);
      localStorage.removeItem(LIST_KEY);
      if (closed) localStorage.setItem(CLOSED_KEY, JSON.stringify({ ...closed, list: closed.list.slice(0, 120) }));
    } catch {
      /* ignorat */
    }
    emit({ track: null, origin: null, playing: false, position: 0, duration: 0, background: false, restored: false, loading: false, buildPct: 0, sleep: null, error: false, missing: false, history: [], list: [], listIndex: -1, listId: 'single', listTitle: '', listBack: false, ended: false, gap: false, closed });
    // Fara asta, notificarea / ecranul de blocare ar ramane „pe Play" si ar continua sa numere minutele unei piese oprite.
    try {
      const ms = navigator.mediaSession;
      ms.playbackState = 'none';
      ms.metadata = null;
      ms.setPositionState?.();
      (['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'nexttrack', 'previoustrack'] as const).forEach((a) => ms.setActionHandler(a, null));
    } catch {
      /* ignorat */
    }
  },

  /** „Urechea” (casti): playerul revine, pe pauza, unde era (piesa, locul ramas si lista). Fara nimic inchis inainte, porneste de la piesa data (`fallback`). */
  reopen(fallback?: HubTrack) {
    const c: ClosedPlayer | null = state.closed ?? (fallback ? { track: fallback, list: [fallback], listIndex: 0, listId: 'single', listTitle: '' } : null);
    if (!c || state.external) return;
    emit({
      track: { ...c.track, lang: hubLang },
      origin: 'hub',
      background: true,
      restored: true,
      playing: false,
      position: 0,
      duration: 0,
      display: null,
      ended: false,
      gap: false,
      error: false,
      missing: false,
      list: c.list,
      listIndex: c.listIndex,
      listId: c.listId,
      listTitle: c.listTitle,
      listBack: false,
      closed: null,
    });
    try {
      localStorage.removeItem(CLOSED_KEY);
    } catch {
      /* ignorat */
    }
    persistListCtx();
    applyMediaSession();
  },

  // ---- Play Blog (modal) ----
  /** Se deschide Play Blog: playerul mic se opreste din redat; notificarea apartine acum modalului. */
  beginExternal() {
    stopKeepAlive();
    if (audio && !audio.paused) audio.pause();
    // Un blog care inca se incarca nu trebuie sa porneasca singur peste povestea sau modalul deschis.
    if (state.loading) {
      ++playToken;
      dropAudio(true);
      emit({ external: true, loading: false, buildPct: 0, playing: false, restored: Boolean(state.track) });
      return;
    }
    emit({ external: true });
  },
  endExternal() {
    emit({ external: false });
    applyMediaSession();
  },

  // ---- afisare in limba cititorului ----
  setDisplay(display: { title: string; category: string; image?: string | null } | null) {
    emit({ display });
    applyMediaSession();
  },

  /** Limba aplicatiei s-a schimbat: titlurile se adapteaza, iar blogul care ruleaza reincepe de la inceput in limba noua. */
  setLanguage(lang: string) {
    if (lang === hubLang) return;
    hubLang = lang;
    const tr = state.track;
    if (!tr || tr.lang === lang) return;
    const wasActive = state.playing || state.loading;
    ++playToken;
    dropAudio(true);
    emit({ playing: false, position: 0, duration: 0, loading: false, buildPct: 0, display: null });
    if (wasActive && !state.external) void hub.playBlog(tr, { resume: 'none' });
    else emit({ track: { ...tr, lang }, restored: true, background: true, origin: 'hub' });
  },

  /** Dupa repornirea aplicatiei: playerul mic apare din nou, in pauza, de unde a ramas (sau doar „urechea” R., daca l-ai inchis). */
  restoreLast() {
    loadQueue();
    hub.loadRate();
    if (state.track || typeof window === 'undefined' || getUiSettingsSync().miniPlayer === 'off') return;
    try {
      const raw = JSON.parse(localStorage.getItem(LAST_KEY) || 'null') as { track?: HubTrack; ratio?: number } | null;
      if (!raw?.track?.slug) {
        if (!state.closed) {
          const c = JSON.parse(localStorage.getItem(CLOSED_KEY) || 'null') as ClosedPlayer | null;
          if (c?.track?.slug && Array.isArray(c.list)) emit({ closed: c });
        }
        return;
      }
      const patch: Partial<HubState> = { track: { ...raw.track, lang: hubLang }, origin: 'hub', background: true, restored: true, playing: false, position: 0, duration: 0, display: null, ended: false, gap: false };
      // Si lista in care erai (capitol / rubrica), ca „next" si „previous” sa mearga la fel dupa repornire.
      try {
        const ctx = JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as { id?: string; title?: string; tracks?: HubTrack[]; index?: number; back?: boolean } | null;
        if (ctx && Array.isArray(ctx.tracks) && typeof ctx.index === 'number' && ctx.tracks[ctx.index]?.slug === raw.track.slug) {
          Object.assign(patch, { list: ctx.tracks, listIndex: ctx.index, listId: ctx.id || 'single', listTitle: ctx.title || '', listBack: Boolean(ctx.back) });
        } else Object.assign(patch, { list: [raw.track], listIndex: 0, listId: 'single', listTitle: '', listBack: false });
      } catch {
        Object.assign(patch, { list: [raw.track], listIndex: 0, listId: 'single', listTitle: '', listBack: false });
      }
      emit(patch);
    } catch {
      /* ignorat */
    }
  },

  // ---- lista ta personalizata („In die Hörliste") ----
  enqueue(track: HubTrack) {
    loadQueue();
    if (state.queue.some((q) => q.slug === track.slug)) return;
    const queue = [...state.queue, track];
    // Daca lista ta e cea activa, ea se completeaza pe loc (pozitiile raman).
    emit(state.listId === 'custom' ? { queue, list: queue } : { queue });
    persistQueue();
    if (state.listId === 'custom') persistListCtx();
  },
  removeFromQueue(i: number) {
    loadQueue();
    const queue = state.queue.filter((_, k) => k !== i);
    if (state.listId === 'custom') {
      // Scoasa piesa curenta ramane in redare; „next" merge la cea care ii urma.
      const listIndex = i < state.listIndex ? state.listIndex - 1 : i === state.listIndex ? i - 1 : state.listIndex;
      emit({ queue, list: queue, listIndex });
      persistListCtx();
    } else emit({ queue });
    persistQueue();
  },
  isQueued: (slug: string) => state.queue.some((q) => q.slug === slug),

  /** Porneste acum un element din lista personalizata (devine lista activa). */
  async playQueueIndex(i: number): Promise<void> {
    loadQueue();
    await hub.playFrom('custom', state.queue, i);
  },

  /** Reia lista ta personalizata: de la piesa si locul unde ai ramas in ea, sau de la inceput. */
  async playCustom(): Promise<void> {
    loadQueue();
    if (state.queue.length > 0) await hub.playList(state.queue, 'custom');
  },

  /**
   * Porneste o piesa dintr-o lista („Hörliste"): lista devine cea activa, iar piesa incepe de la inceput.
   * `next` / `previous` se misca in aceasta lista, fara sa o consume.
   */
  async playFrom(id: string, tracks: HubTrack[], index: number, title?: string): Promise<void> {
    loadQueue();
    if (state.external) return;
    const tr = tracks[index];
    if (!tr) return;
    const back = state.listId === id && index < state.listIndex;
    await hub.playBlog(tr, { resume: 'none', list: { id, tracks, index, title: title ?? (state.listId === id ? state.listTitle : '') }, back });
  },

  /**
   * „Ascultă capitolul / rubrica": porneste lista de unde ai ramas ultima data in ea (piesa si locul), sau de la prima.
   * Daca lista asta e deja cea activa, doar reia / pune pe pauza.
   */
  async playList(tracks: HubTrack[] | Omit<HubTrack, 'lang'>[], id: string, title = ''): Promise<void> {
    loadQueue();
    if (state.external || tracks.length === 0) return;
    const list = tracks.map((t) => ({ ...t, lang: hubLang }));
    if (state.listId === id && state.track && list.some((t) => t.slug === state.track!.slug)) {
      hub.toggle();
      return;
    }
    const saved = readListPos(id);
    const at = saved ? list.findIndex((t) => t.slug === saved.slug) : -1;
    await hub.playBlog(list[Math.max(0, at)], { startRatio: at >= 0 && saved ? saved.ratio : 0, list: { id, tracks: list, index: Math.max(0, at), title }, back: false });
  },

  /**
   * Porneste un blog in limba aplicatiei: intai fisierul pregenerat, altfel vocea se construieste din text.
   * Orice alt sunet in curs se opreste inainte. Intoarce `false` daca nu se poate reda.
   */
  async playBlog(
    track: Omit<HubTrack, 'lang'> & { lang?: string },
    opts: { resume?: 'auto' | 'force' | 'none'; startRatio?: number; list?: { id: string; tracks: HubTrack[]; index: number; title?: string }; back?: boolean } = {},
  ): Promise<boolean> {
    loadQueue();
    if (state.external) return false;
    // Vizitatorii nu asculta (ca la articole): apare mesajul de autentificare.
    if (!canListen(track)) {
      blockedListen(track);
      return false;
    }
    const t: HubTrack = { ...track, lang: hubLang };
    const token = ++playToken;
    const previous = state.track && state.track.slug !== t.slug ? state.track : null;
    // Piesa urmatoare are adresa gata (rezolvata cat timp ruleaza cea veche): se porneste pe loc, in acelasi moment cu sfarsitul
    // celei vechi, fara nicio asteptare. Asa merge si cu ecranul blocat, cand telefonul opreste ce sta in asteptare.
    const readyUrl = urlCache.get(urlKey(t, t.lang)) ?? null;
    const hadAudio = Boolean(audio);
    dropAudio(false);
    clearGap();
    // Fara adresa gata, elementul nu ramane in pauza cat se afla adresa (telefonul ar inchide sesiunea audio): canta liniste in bucla.
    if (hadAudio && !readyUrl) startKeepAlive();
    // Doar piesa curenta isi tine locul ramas: cea lasata in urma reincepe de la inceput data viitoare.
    if (previous) clearSavedPosition(previous);

    // Lista activa: cea data, sau cea in care se afla deja piesa, sau un singur articol.
    let ctx: { id: string; tracks: HubTrack[]; index: number; back: boolean; title: string };
    if (opts.list) ctx = { ...opts.list, back: Boolean(opts.back), title: opts.list.title ?? '' };
    else {
      const i = state.list.findIndex((x) => x.slug === t.slug);
      ctx = i >= 0 ? { id: state.listId, tracks: state.list, index: i, back: i < state.listIndex, title: state.listTitle } : { id: 'single', tracks: [t], index: 0, back: false, title: '' };
    }
    try {
      localStorage.removeItem(CLOSED_KEY);
    } catch {
      /* ignorat */
    }
    emit({
      closed: null,
      listTitle: ctx.title,
      track: t,
      origin: 'hub',
      background: true,
      restored: false,
      loading: true,
      buildPct: 0,
      playing: false,
      position: 0,
      duration: 0,
      display: null,
      error: false,
      missing: false,
      ended: false,
      gap: false,
      list: ctx.tracks,
      listIndex: ctx.index,
      listId: ctx.id,
      listBack: ctx.back,
    });
    persistListCtx();
    writeListPos(ctx.id, t.slug, typeof opts.startRatio === 'number' ? opts.startRatio : 0);
    applyMediaSession();
    ensureCatalog();

    // Fara sunet disponibil playerul ramane vizibil, pe pauza, cu mesaj; un nou Play incearca din nou.
    const fail = (missing = false) => {
      stopKeepAlive();
      if (token === playToken) emit({ loading: false, buildPct: 0, restored: true, error: true, missing, playing: false });
      return false;
    };
    // Marturiile au voce DOAR pregenerata de admin: daca lipseste, nu se genereaza nimic (ar iesi un fisier gresit si ar costa), iar cititorul primeste un mesaj.
    const isTestimony = t.table === 'testimonies' || t.slug.startsWith('m-');
    try {
      let url: string | null = readyUrl;
      if (!url) url = await fetchAudioUrl(t);
      if (token !== playToken) return false;
      if (!url && !isTestimony && t.table && t.rawSlug) {
        const text = await loadSpeechText(t.rawSlug, t.lang, t.table);
        if (token !== playToken) return false;
        if (text) {
          url = await buildSpeechUrl(text, t.lang, { slug: t.slug, title: t.title }, (pct) => token === playToken && emit({ buildPct: pct }), () => token !== playToken);
        }
      }
      if (token !== playToken) return false;
      if (!url && isTestimony) {
        reportMissingAudio(t);
        return fail(true);
      }
      if (!url) return fail();

      const el = sharedEl();
      keepAliveOn = false;
      el.loop = false;
      unbind(el);
      // Filtrul de voce (admin) cere sursa cu CORS; odata legat de Web Audio, elementul o cere pentru toate piesele.
      const fxMode = voiceFxFor(t);
      if (fxMode !== 'off' || voiceFxEngaged()) el.crossOrigin = 'anonymous';
      el.src = url;
      el.load?.();
      applyRate(el);
      applyVoiceFx(el, fxMode);
      audioLog(readyUrl ? 'start-pe-loc' : 'start-dupa-cerere', el);
      hub.attach(el, t, 'hub');
      const mode = opts.resume ?? 'auto';
      const ratio =
        typeof opts.startRatio === 'number' ? opts.startRatio : mode === 'none' ? 0 : mode === 'force' || getUiSettingsSync().resumePos ? getSavedRatio(t.slug, t.lang) : 0;
      if (ratio > 0) el.addEventListener('loadedmetadata', () => token === playToken && (el.currentTime = ratio * el.duration), { once: true });
      try {
        el.muted = false;
        el.volume = 1;
      } catch {
        /* ignorat */
      }
      audioDiag(el, token);
      await el.play().catch(() => {});
      try {
        if (!el.paused) navigator.mediaSession.playbackState = 'playing';
      } catch {
        /* ignorat */
      }
      return true;
    } catch {
      return fail();
    }
  },

  /** Urmatorul din lista activa (de la un articol singur: din lista ta personalizata, daca ai una). */
  async next(): Promise<void> {
    loadQueue();
    if (state.external) return;
    const t = nextTarget();
    if (t) await hub.playFrom(t.id, t.tracks, t.index);
  },

  /** Anteriorul din lista activa, de la inceputul lui. La prima piesa nu mai exista „anterior". */
  async prev(): Promise<void> {
    loadQueue();
    if (state.external || state.listIndex <= 0) return;
    await hub.playFrom(state.listId, state.list, state.listIndex - 1);
  },

  async playRandom(): Promise<void> {
    if (state.external) return;
    const all = (await fetchCatalog()).all.filter((t) => t.slug !== state.track?.slug);
    if (all.length) await hub.playBlog(all[Math.floor(Math.random() * all.length)]);
  },

  setMode(mode: HubMode) {
    emit({ mode });
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* ignorat */
    }
  },

  async playNext(): Promise<void> {
    await hub.next();
  },

  // ---- temporizator de somn ----
  setSleep(minutes: number | 'end' | null) {
    clearTimeout(sleepTimer);
    if (minutes === null || minutes === 'end') {
      emit({ sleep: minutes });
      return;
    }
    emit({ sleep: Date.now() + minutes * 60000 });
    sleepTimer = setTimeout(() => {
      const a = audio;
      if (!a) return emit({ sleep: null });
      const start = a.volume;
      let step = 0;
      const fade = setInterval(() => {
        step += 1;
        a.volume = Math.max(0, start * (1 - step / 15));
        if (step >= 15) {
          clearInterval(fade);
          a.pause();
          a.volume = start;
          emit({ sleep: null });
        }
      }, 200);
    }, minutes * 60000);
  },

  // ---- ascultare offline ----
  async isOffline(url: string): Promise<boolean> {
    if (typeof caches === 'undefined') return false;
    try {
      return Boolean(await (await caches.open(OFFLINE_CACHE)).match(url));
    } catch {
      return false;
    }
  },
  async saveOffline(slug: string, lang: string): Promise<boolean> {
    if (typeof caches === 'undefined') return false;
    try {
      const d = await (await fetch(`/api/blog-audio?slug=${encodeURIComponent(slug)}&language=${lang}`)).json();
      if (!d?.audioUrl) return false;
      const res = await fetch(d.audioUrl as string);
      if (!res.ok) return false;
      await (await caches.open(OFFLINE_CACHE)).put(d.audioUrl as string, res);
      return true;
    } catch {
      return false;
    }
  },
  async removeOffline(slug: string, lang: string): Promise<void> {
    try {
      const d = await (await fetch(`/api/blog-audio?slug=${encodeURIComponent(slug)}&language=${lang}`)).json();
      if (d?.audioUrl) await (await caches.open(OFFLINE_CACHE)).delete(d.audioUrl as string);
    } catch {
      /* ignorat */
    }
  },
};

function subscribe(cb: () => void) {
  loadQueue();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useAudioHub(): HubState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
