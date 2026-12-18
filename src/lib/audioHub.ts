'use client';

// Centrul audio al aplicatiei. Regula de baza: UN SINGUR sunet odata.
//  - „Playerul mic" = ascultarea simpla (butonul Play din articol, „Jetzt hören", lista de asteptare).
//  - „Play Blog" (modalul dinamic) este separat: cat timp e deschis, playerul mic se opreste din redat si isi
//    reia locul cand modalul se inchide (vezi `beginExternal` / `endExternal`).
// Totul se activeaza din admin (vezi `uiSettings`); fara ele, nimic din asta nu ruleaza.

import { useSyncExternalStore } from 'react';
import { getUiSettingsSync } from '@/lib/uiSettings';
import { wideArtwork, ARTWORK_SIZE } from '@/lib/mediaArtwork';
import { loadSpeechText, buildSpeechUrl } from '@/lib/blogSpeech';
import { fetchCatalog } from '@/lib/audioCatalog';

export type HubLang = 'de' | 'en' | 'ru' | 'ro';
/** Ce se intampla cand se termina un blog: `stop` = ca pana acum (urmeaza lista, apoi gata), `continue` = urmatorul din lista oficiala, `repeat` = acelasi blog. */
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
  /** Momentul (ms) la care se opreste somnul, sau `'end'` = la sfarsitul blogului. */
  sleep: number | 'end' | null;
  /** Titlul si categoria in limba cititorului (le completeaza `AudioHubSync`). */
  display: { title: string; category: string } | null;
  /** Play Blog (modalul) este deschis. */
  external: boolean;
  /** Audio-ul nu a putut fi pornit (nu exista fisier si nici text din care sa se construiasca). */
  error: boolean;
  /** Blogurile ascultate inainte de cel curent (pentru „anteriorul"). */
  history: HubTrack[];
  mode: HubMode;
}

const QUEUE_KEY = 'radikalAudioQueue';
const MODE_KEY = 'radikalAudioMode';
const LAST_KEY = 'radikalAudioLast';
const LIST_KEY = 'radikalAudioList';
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
  sleep: null,
  display: null,
  external: false,
  error: false,
  history: [],
  mode: 'stop',
};
const listeners = new Set<() => void>();
let sleepTimer: ReturnType<typeof setTimeout> | undefined;
let gapTimer: ReturnType<typeof setTimeout> | undefined;
let gapTarget: ListTarget | null = null;
let lastSave = 0;
let queueLoaded = false;

interface ListTarget {
  id: string;
  tracks: HubTrack[];
  index: number;
}

type Bound = HTMLAudioElement & { __hubUnbind?: () => void };

function emit(patch: Partial<HubState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function loadQueue() {
  if (queueLoaded || typeof window === 'undefined') return;
  queueLoaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    if (Array.isArray(raw)) state = { ...state, queue: raw.filter((x) => x && typeof x.slug === 'string' && typeof x.href === 'string') };
    const m = localStorage.getItem(MODE_KEY);
    if (m === 'continue' || m === 'repeat') state = { ...state, mode: m };
  } catch {
    /* ignorat */
  }
}

/** Urmatoarea piesa: din lista activa; de la un articol singur, lista ta personalizata (daca ai pus ceva in ea). */
function nextTarget(): ListTarget | null {
  if (state.listIndex < state.list.length - 1) return { id: state.listId, tracks: state.list, index: state.listIndex + 1 };
  if (state.listId === 'single' && state.queue.length > 0) return { id: 'custom', tracks: state.queue, index: 0 };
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
    else localStorage.setItem(LIST_KEY, JSON.stringify({ id: state.listId, tracks: state.list.slice(0, 120), index: state.listIndex, back: state.listBack }));
  } catch {
    /* ignorat */
  }
}

function clearGap() {
  clearTimeout(gapTimer);
  gapTimer = undefined;
  gapTarget = null;
  if (state.gap) emit({ gap: false });
}

function ensureCatalog() {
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
  if (!audio || !state.track) return;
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
    if (ratio >= 0.97) {
      localStorage.removeItem(`${POS_PREFIX}${t.slug}:${t.lang}`);
      localStorage.removeItem(LAST_KEY);
    } else {
      localStorage.setItem(`${POS_PREFIX}${t.slug}:${t.lang}`, String(ratio));
      // Pentru „reintru in aplicatie si playerul mic e unde l-am lasat".
      if (state.origin !== null && ui.miniPlayer !== 'off') localStorage.setItem(LAST_KEY, JSON.stringify({ track: t, ratio }));
      // Lista (capitol / rubrica) tine minte ultima piesa si locul ei: „Ascultă capitolul" continua de acolo.
      if (state.listIndex >= 0 && state.list[state.listIndex]?.slug === t.slug) writeListPos(state.listId, t.slug, ratio);
    }
  } catch {
    /* ignorat */
  }
}

// ---- Media Session (notificare, ecran de blocare) ---------------------------------------------------
function applyMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !state.track || state.external) return;
  const t = state.track;
  const title = state.display?.title || t.titles?.[hubLang as HubLang] || t.title;
  const album = state.display?.category || 'Radikale Bibellehre';
  const set = (art: { src: string; sizes: string; type: string }[]) => {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'RADIKAL.', album, artwork: art });
    } catch {
      /* ignorat */
    }
  };
  set(t.imageUrl ? [{ src: t.imageUrl, sizes: '512x512', type: 'image/jpeg' }] : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }]);
  if (t.imageUrl) {
    void wideArtwork(t.imageUrl).then((d) => {
      if (d && state.track === t && !state.external) set([{ src: d, sizes: ARTWORK_SIZE, type: 'image/jpeg' }]);
    });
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
function bind(a: HTMLAudioElement) {
  const sync = () => emit({ position: a.currentTime || 0, duration: Number.isFinite(a.duration) ? a.duration : 0, playing: !a.paused && !a.ended });
  const onTime = () => {
    emit({ position: a.currentTime || 0, duration: Number.isFinite(a.duration) ? a.duration : 0 });
    savePosition();
  };
  const onPause = () => {
    savePosition(true);
    sync();
  };
  const onEnded = () => {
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
    // „Danach Ende" opreste dupa piesa curenta; lista ta personalizata, pusa dupa un articol singur, merge totusi mai departe.
    if (target && (state.mode === 'continue' || (target.id === 'custom' && state.listId === 'single'))) {
      writeListPos(target.id, target.tracks[target.index].slug, 0);
      gapTarget = target;
      emit({ gap: true, playing: false });
      gapTimer = setTimeout(() => {
        const t = gapTarget;
        gapTimer = undefined;
        gapTarget = null;
        emit({ gap: false });
        if (t) void hub.playFrom(t.id, t.tracks, t.index);
      }, GAP_MS);
      return;
    }
    // Lista s-a terminat: playerul ramane pe ultima piesa, cu „Replay"; data viitoare lista porneste de la inceput.
    writeListPos(state.listId, null);
    emit({ ended: true, playing: false, position: Number.isFinite(a.duration) ? a.duration : state.position });
  };
  a.addEventListener('timeupdate', onTime);
  a.addEventListener('play', sync);
  a.addEventListener('pause', onPause);
  a.addEventListener('durationchange', sync);
  a.addEventListener('ended', onEnded);
  (a as Bound).__hubUnbind = () => {
    a.removeEventListener('timeupdate', onTime);
    a.removeEventListener('play', sync);
    a.removeEventListener('pause', onPause);
    a.removeEventListener('durationchange', sync);
    a.removeEventListener('ended', onEnded);
  };
  sync();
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
    emit({ track, origin, background: origin === 'hub', restored: false, loading: false, buildPct: 0, error: false, ended: false });
    // Ascultarea simpla din articol: o lista cu un singur element (daca nu face parte din lista activa).
    if (origin === 'page' && !state.list.some((x) => x.slug === track.slug)) {
      emit({ list: [track], listIndex: 0, listId: 'single', listBack: false });
      persistListCtx();
    }
    applyMediaSession();
    ensureCatalog();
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
    // Cat timp se asteapta cele 2 secunde dintre piese: Play porneste imediat urmatoarea, Pauza o anuleaza.
    if (gapTimer) {
      const t = gapTarget;
      clearGap();
      if (play !== false && t) void hub.playFrom(t.id, t.tracks, t.index);
      else emit({ ended: true });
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
    }
  },

  seekBy(d: number) {
    if (audio) hub.seek(audio.currentTime + d);
  },

  /** Inchide playerul mic: se opreste sunetul si dispare. Lista personalizata si locul ramas in capitole / rubrici se pastreaza. */
  stop() {
    ++playToken;
    clearGap();
    dropAudio(true);
    clearTimeout(sleepTimer);
    try {
      localStorage.removeItem(LAST_KEY);
      localStorage.removeItem(LIST_KEY);
    } catch {
      /* ignorat */
    }
    emit({ track: null, origin: null, playing: false, position: 0, duration: 0, background: false, restored: false, loading: false, buildPct: 0, sleep: null, error: false, history: [], list: [], listIndex: -1, listId: 'single', listBack: false, ended: false, gap: false });
    try {
      navigator.mediaSession.metadata = null;
    } catch {
      /* ignorat */
    }
  },

  // ---- Play Blog (modal) ----
  /** Se deschide Play Blog: playerul mic se opreste din redat; notificarea apartine acum modalului. */
  beginExternal() {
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
  setDisplay(display: { title: string; category: string } | null) {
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

  /** Dupa repornirea aplicatiei: playerul mic apare din nou, in pauza, de unde a ramas. */
  restoreLast() {
    loadQueue();
    if (state.track || typeof window === 'undefined' || getUiSettingsSync().miniPlayer === 'off') return;
    try {
      const raw = JSON.parse(localStorage.getItem(LAST_KEY) || 'null') as { track?: HubTrack; ratio?: number } | null;
      if (!raw?.track?.slug) return;
      const patch: Partial<HubState> = { track: { ...raw.track, lang: hubLang }, origin: 'hub', background: true, restored: true, playing: false, position: 0, duration: 0, display: null, ended: false, gap: false };
      // Si lista in care erai (capitol / rubrica), ca „next" si „previous" sa mearga la fel dupa repornire.
      try {
        const ctx = JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as { id?: string; tracks?: HubTrack[]; index?: number; back?: boolean } | null;
        if (ctx && Array.isArray(ctx.tracks) && typeof ctx.index === 'number' && ctx.tracks[ctx.index]?.slug === raw.track.slug) {
          Object.assign(patch, { list: ctx.tracks, listIndex: ctx.index, listId: ctx.id || 'single', listBack: Boolean(ctx.back) });
        } else Object.assign(patch, { list: [raw.track], listIndex: 0, listId: 'single', listBack: false });
      } catch {
        Object.assign(patch, { list: [raw.track], listIndex: 0, listId: 'single', listBack: false });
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
  async playFrom(id: string, tracks: HubTrack[], index: number): Promise<void> {
    loadQueue();
    if (state.external) return;
    const tr = tracks[index];
    if (!tr) return;
    const back = state.listId === id && index < state.listIndex;
    // O lista cu mai multe piese merge singura mai departe (ca „Danach Ende" sa nu o opreasca dupa prima).
    if (tracks.length > 1 && state.mode === 'stop') hub.setMode('continue');
    await hub.playBlog(tr, { resume: 'none', list: { id, tracks, index }, back });
  },

  /**
   * „Ascultă capitolul / rubrica": porneste lista de unde ai ramas ultima data in ea (piesa si locul), sau de la prima.
   * Daca lista asta e deja cea activa, doar reia / pune pe pauza.
   */
  async playList(tracks: HubTrack[] | Omit<HubTrack, 'lang'>[], id: string): Promise<void> {
    loadQueue();
    if (state.external || tracks.length === 0) return;
    const list = tracks.map((t) => ({ ...t, lang: hubLang }));
    if (state.listId === id && state.track && list.some((t) => t.slug === state.track!.slug)) {
      hub.toggle();
      return;
    }
    const saved = readListPos(id);
    const at = saved ? list.findIndex((t) => t.slug === saved.slug) : -1;
    if (list.length > 1 && state.mode === 'stop') hub.setMode('continue');
    await hub.playBlog(list[Math.max(0, at)], { startRatio: at >= 0 && saved ? saved.ratio : 0, list: { id, tracks: list, index: Math.max(0, at) }, back: false });
  },

  /**
   * Porneste un blog in limba aplicatiei: intai fisierul pregenerat, altfel vocea se construieste din text.
   * Orice alt sunet in curs se opreste inainte. Intoarce `false` daca nu se poate reda.
   */
  async playBlog(
    track: Omit<HubTrack, 'lang'> & { lang?: string },
    opts: { resume?: 'auto' | 'force' | 'none'; startRatio?: number; list?: { id: string; tracks: HubTrack[]; index: number }; back?: boolean } = {},
  ): Promise<boolean> {
    loadQueue();
    if (state.external) return false;
    const t: HubTrack = { ...track, lang: hubLang };
    const token = ++playToken;
    const previous = state.track && state.track.slug !== t.slug ? state.track : null;
    clearGap();
    dropAudio(true);
    // Doar piesa curenta isi tine locul ramas: cea lasata in urma reincepe de la inceput data viitoare.
    if (previous) clearSavedPosition(previous);

    // Lista activa: cea data, sau cea in care se afla deja piesa, sau un singur articol.
    let ctx: { id: string; tracks: HubTrack[]; index: number; back: boolean };
    if (opts.list) ctx = { ...opts.list, back: Boolean(opts.back) };
    else {
      const i = state.list.findIndex((x) => x.slug === t.slug);
      ctx = i >= 0 ? { id: state.listId, tracks: state.list, index: i, back: i < state.listIndex } : { id: 'single', tracks: [t], index: 0, back: false };
    }
    emit({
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
    const fail = () => {
      if (token === playToken) emit({ loading: false, buildPct: 0, restored: true, error: true, playing: false });
      return false;
    };
    try {
      let url: string | null = null;
      try {
        const r = await fetch(`/api/blog-audio?slug=${encodeURIComponent(t.audioSlug ?? t.slug)}&language=${t.lang}`);
        const d = await r.json();
        if (d?.audioUrl) url = await resolveUrl(d.audioUrl as string);
      } catch {
        /* cadem pe constructia din text */
      }
      if (token !== playToken) return false;
      if (!url && t.table && t.rawSlug) {
        const text = await loadSpeechText(t.rawSlug, t.lang, t.table);
        if (token !== playToken) return false;
        if (text) {
          url = await buildSpeechUrl(text, t.lang, { slug: t.slug, title: t.title }, (pct) => token === playToken && emit({ buildPct: pct }), () => token !== playToken);
        }
      }
      if (token !== playToken) return false;
      if (!url) return fail();

      const el = new Audio(url);
      el.preload = 'auto';
      hub.attach(el, t, 'hub');
      const mode = opts.resume ?? 'auto';
      const ratio =
        typeof opts.startRatio === 'number' ? opts.startRatio : mode === 'none' ? 0 : mode === 'force' || getUiSettingsSync().resumePos ? getSavedRatio(t.slug, t.lang) : 0;
      if (ratio > 0) el.addEventListener('loadedmetadata', () => (el.currentTime = ratio * el.duration), { once: true });
      await el.play().catch(() => {});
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
