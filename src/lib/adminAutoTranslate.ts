// Traducere automata la runtime DOAR pentru panoul de administrare.
// Textele raman scrise in romana in cod; cand se alege alta limba, nodurile de text
// si atributele vizibile se inlocuiesc pe loc (nodeValue / setAttribute), fara sa mutam
// sau sa invelim vreun nod, deci React ramane stapan pe DOM.
// Costul DeepL este limitat: cache local + cache Supabase (via /api/translate), loturi,
// filtre stricte si un buget maxim de caractere pe pagina incarcata.

export type AdminTrLang = 'ro' | 'de' | 'en' | 'ru';
export const ADMIN_TR_LANGS: AdminTrLang[] = ['ro', 'de', 'en', 'ru'];
export const ADMIN_LANG_STORAGE_KEY = 'radikalAdminLang';
const CACHE_STORAGE_KEY = 'radikalAdminTrCache';

export const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
export const MAX_TEXT_LEN = 400;
export const BATCH_MAX_TEXTS = 40;
export const BATCH_MAX_CHARS = 4000;
export const SESSION_CHAR_BUDGET = 80000;
export const MAX_PERSISTED_ENTRIES = 4000;
export const DEBOUNCE_MS = 250;
const FAILURE_COOLDOWN_MS = 30000;
const MAX_FAILURES = 3;

export type TranslateBatchFn = (texts: string[], target: string, source?: string) => Promise<string[]>;

export function isAdminTrLang(v: unknown): v is AdminTrLang {
  return typeof v === 'string' && ADMIN_TR_LANGS.indexOf(v as AdminTrLang) >= 0;
}

export function readStoredLang(): AdminTrLang {
  try {
    const v = typeof window !== 'undefined' ? window.localStorage.getItem(ADMIN_LANG_STORAGE_KEY) : null;
    return isAdminTrLang(v) ? v : 'ro';
  } catch {
    return 'ro';
  }
}

export function storeLang(lang: AdminTrLang): void {
  try {
    window.localStorage.setItem(ADMIN_LANG_STORAGE_KEY, lang);
  } catch {
    /* mod privat — alegerea ramane doar in memorie */
  }
}

// ---------------------------------------------------------------------------
// Reguli: ce text merita trimis la traducere
// ---------------------------------------------------------------------------
let letterRe: RegExp;
try {
  letterRe = new RegExp('\\p{L}', 'gu');
} catch {
  letterRe = /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/g;
}

function countLetters(s: string): number {
  const m = s.match(letterRe);
  return m ? m.length : 0;
}

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const URL_RE = /(https?:\/\/|www\.)\S+|\b\S+:\/\/\S+/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i;
const HEX_RE = /^[0-9a-f]{16,}$/i;
const CODE_MARKERS_RE = /(=>|&&|\|\||<\/?[a-z][^>]*>|\{\{|\}\}|;\s*$|^\s*[{[].*[}\]]\s*$)/i;
const FILE_RE = /\.(png|jpe?g|gif|webp|svg|mp3|mp4|wav|pdf|json|js|ts|tsx|css|html?)$/i;

export function shouldTranslateText(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const t = raw.trim();
  if (t.length < 2 || t.length > MAX_TEXT_LEN) return false;
  if (countLetters(t) < 2) return false;
  if (EMAIL_RE.test(t) || URL_RE.test(t)) return false;
  if (CODE_MARKERS_RE.test(t)) return false;
  if (!/\s/.test(t)) {
    if (UUID_RE.test(t) || HEX_RE.test(t) || FILE_RE.test(t)) return false;
    // un singur cuvant cu _ / \ . # = { } camelCase arata a cod, nu a text de interfata
    if (/[_\\/#={}<>]/.test(t) || /[a-z\u0430-\u044f][A-Z]/.test(t) || /\w\.\w/.test(t)) return false;
  }
  return true;
}

const SKIP_TEXT_SELECTOR = [
  '[data-no-translate]',
  '[translate="no"]',
  'textarea',
  'input',
  'pre',
  'code',
  'script',
  'style',
  'noscript',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  '[contenteditable="plaintext-only"]',
].join(',');

// La atribute (placeholder etc.) input/textarea sunt permise: se traduce doar eticheta, nu valoarea
const SKIP_ATTR_SELECTOR = '[data-no-translate],[translate="no"],pre,code,script,style';

export function isTextExcluded(el: Element | null): boolean {
  return !el || !!el.closest(SKIP_TEXT_SELECTOR);
}

export function isAttrExcluded(el: Element | null): boolean {
  return !el || !!el.closest(SKIP_ATTR_SELECTOR);
}

// ---------------------------------------------------------------------------
// Colectare
// ---------------------------------------------------------------------------
export type TrTarget =
  | { kind: 'text'; node: Text; source: string }
  | { kind: 'attr'; el: Element; attr: string; source: string };

const ATTR_SELECTOR = TRANSLATABLE_ATTRS.map((a) => '[' + a + ']').join(',');

export function splitWhitespace(s: string): { lead: string; core: string; trail: string } {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s) as RegExpExecArray;
  return { lead: m[1], core: m[2], trail: m[3] };
}

export function collectTextNodes(root: Node): Text[] {
  const out: Text[] = [];
  if (root.nodeType === 3) {
    out.push(root as Text);
    return out;
  }
  if (root.nodeType !== 1 && root.nodeType !== 11) return out;
  const doc = root.ownerDocument || (root as Document);
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  let n = walker.nextNode();
  while (n) {
    out.push(n as Text);
    n = walker.nextNode();
  }
  return out;
}

export function collectElementsWithAttrs(root: Node): Element[] {
  const out: Element[] = [];
  if (root.nodeType === 1 && (root as Element).matches(ATTR_SELECTOR)) out.push(root as Element);
  if (root.nodeType === 1 || root.nodeType === 11) {
    const list = (root as Element | DocumentFragment).querySelectorAll(ATTR_SELECTOR);
    for (let i = 0; i < list.length; i++) out.push(list[i]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Motorul
// ---------------------------------------------------------------------------
export interface AdminTranslatorOptions {
  root: Element;
  translateBatch: TranslateBatchFn;
  onBusyChange?: (busy: boolean) => void;
  debounceMs?: number;
  charBudget?: number;
  storage?: Storage | null;
}

export interface AdminTranslator {
  setLang(lang: AdminTrLang): void;
  /** Ruleaza imediat ce este in coada (pentru teste) */
  flush(): Promise<void>;
  dispose(): void;
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createAdminTranslator(opts: AdminTranslatorOptions): AdminTranslator {
  const { root, translateBatch } = opts;
  const debounceMs = opts.debounceMs == null ? DEBOUNCE_MS : opts.debounceMs;
  const budget = opts.charBudget == null ? SESSION_CHAR_BUDGET : opts.charBudget;
  const storage = opts.storage === undefined ? getStorage() : opts.storage;

  const origText = new WeakMap<Text, string>();
  const appliedText = new WeakMap<Text, string>();
  const origAttr = new WeakMap<Element, { [attr: string]: string }>();
  const appliedAttr = new WeakMap<Element, { [attr: string]: string }>();

  let lang: AdminTrLang = 'ro';
  let generation = 0;
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let busy = false;
  let spent = 0;
  let failures = 0;
  let cooldownUntil = 0;
  let disposed = false;

  const pending = new Set<Node>();
  const pendingAttrEls = new Set<Element>();
  // traduceri reusite (ca text original taiat -> text tradus), pe limba curenta
  let cache = new Map<string, string>();
  // texte care au revenit identice (marci, nume proprii): nu le mai cerem in aceasta sesiune
  const unchanged = new Set<string>();

  function loadCache(l: AdminTrLang) {
    cache = new Map();
    if (!storage) return;
    try {
      const all = JSON.parse(storage.getItem(CACHE_STORAGE_KEY) || '{}');
      const mine = all && all[l];
      if (mine) Object.keys(mine).forEach((k) => cache.set(k, mine[k]));
    } catch {
      /* cache corupt — il ignoram */
    }
  }

  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  function persistCache() {
    if (!storage || persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      try {
        const all = JSON.parse(storage.getItem(CACHE_STORAGE_KEY) || '{}') || {};
        const entries: [string, string][] = [];
        cache.forEach((v, k) => entries.push([k, v]));
        const keep = entries.slice(Math.max(0, entries.length - MAX_PERSISTED_ENTRIES));
        const obj: { [k: string]: string } = {};
        keep.forEach(([k, v]) => { obj[k] = v; });
        all[lang] = obj;
        storage.setItem(CACHE_STORAGE_KEY, JSON.stringify(all));
      } catch {
        /* storage plin sau blocat */
      }
    }, 500);
  }

  function setBusy(b: boolean) {
    if (busy === b) return;
    busy = b;
    if (opts.onBusyChange) opts.onBusyChange(b);
  }

  // ---- aplicare / restaurare -------------------------------------------------
  function applyText(node: Text, source: string, translated: string) {
    const { lead, trail } = splitWhitespace(source);
    const next = lead + translated + trail;
    appliedText.set(node, next);
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function applyAttr(el: Element, attr: string, source: string, translated: string) {
    const { lead, trail } = splitWhitespace(source);
    const next = lead + translated + trail;
    const a = appliedAttr.get(el) || {};
    a[attr] = next;
    appliedAttr.set(el, a);
    if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
  }

  function restoreAll() {
    const nodes = collectTextNodes(root);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const applied = appliedText.get(n);
      const orig = origText.get(n);
      if (applied !== undefined && orig !== undefined && n.nodeValue === applied) n.nodeValue = orig;
      appliedText.delete(n);
      origText.delete(n);
    }
    const els = collectElementsWithAttrs(root);
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const applied = appliedAttr.get(el);
      const orig = origAttr.get(el);
      if (applied && orig) {
        Object.keys(applied).forEach((attr) => {
          if (el.getAttribute(attr) === applied[attr] && orig[attr] !== undefined) el.setAttribute(attr, orig[attr]);
        });
      }
      appliedAttr.delete(el);
      origAttr.delete(el);
    }
  }

  // ---- colectare tinte noi / schimbate ---------------------------------------
  function targetsFor(nodes: Node[], attrEls: Element[]): TrTarget[] {
    const targets: TrTarget[] = [];
    const seenText = new Set<Text>();
    nodes.forEach((start) => {
      collectTextNodes(start).forEach((n) => {
        if (seenText.has(n)) return;
        seenText.add(n);
        if (!n.isConnected || !root.contains(n)) return;
        const cur = n.nodeValue || '';
        // valoarea scrisa de noi insine: nu e text nou
        if (appliedText.get(n) === cur) return;
        // React a pus text nou (romana): devine noul original
        origText.set(n, cur);
        appliedText.delete(n);
        if (!shouldTranslateText(cur) || isTextExcluded(n.parentElement)) return;
        targets.push({ kind: 'text', node: n, source: cur });
      });
    });
    const seenEl = new Set<Element>();
    const allAttrEls = attrEls.slice();
    nodes.forEach((start) => {
      if (start.nodeType === 1 || start.nodeType === 11) collectElementsWithAttrs(start).forEach((e) => allAttrEls.push(e));
    });
    allAttrEls.forEach((el) => {
      if (seenEl.has(el)) return;
      seenEl.add(el);
      if (!el.isConnected || !root.contains(el) || isAttrExcluded(el)) return;
      for (let i = 0; i < TRANSLATABLE_ATTRS.length; i++) {
        const attr = TRANSLATABLE_ATTRS[i];
        const cur = el.getAttribute(attr);
        if (cur == null) continue;
        const applied = appliedAttr.get(el);
        if (applied && applied[attr] === cur) continue;
        const o = origAttr.get(el) || {};
        o[attr] = cur;
        origAttr.set(el, o);
        if (applied) delete applied[attr];
        if (!shouldTranslateText(cur)) continue;
        targets.push({ kind: 'attr', el, attr, source: cur });
      }
    });
    return targets;
  }

  function cacheKey(core: string) {
    return core;
  }

  // Aplica din cache ce se poate; intoarce ce a ramas de cerut
  function applyFromCache(targets: TrTarget[]): TrTarget[] {
    const rest: TrTarget[] = [];
    targets.forEach((t) => {
      const core = splitWhitespace(t.source).core;
      const hit = cache.get(cacheKey(core));
      if (hit !== undefined) {
        if (t.kind === 'text') applyText(t.node, t.source, hit);
        else applyAttr(t.el, t.attr, t.source, hit);
      } else if (!unchanged.has(core)) {
        rest.push(t);
      }
    });
    return rest;
  }

  function stillCurrent(t: TrTarget): boolean {
    return t.kind === 'text' ? t.node.nodeValue === t.source : t.el.getAttribute(t.attr) === t.source;
  }

  function makeBatches(cores: string[]): string[][] {
    const batches: string[][] = [];
    let cur: string[] = [];
    let chars = 0;
    cores.forEach((c) => {
      if (cur.length && (cur.length >= BATCH_MAX_TEXTS || chars + c.length > BATCH_MAX_CHARS)) {
        batches.push(cur);
        cur = [];
        chars = 0;
      }
      cur.push(c);
      chars += c.length;
    });
    if (cur.length) batches.push(cur);
    return batches;
  }

  async function translateTargets(targets: TrTarget[], gen: number) {
    let rest = applyFromCache(targets);
    if (!rest.length) return;
    if (Date.now() < cooldownUntil || failures >= MAX_FAILURES) return;

    const unique: string[] = [];
    const seen = new Set<string>();
    rest.forEach((t) => {
      const core = splitWhitespace(t.source).core;
      if (!seen.has(core)) {
        seen.add(core);
        unique.push(core);
      }
    });

    const batches = makeBatches(unique);
    for (let b = 0; b < batches.length; b++) {
      if (gen !== generation || disposed) return;
      const batch = batches[b];
      const size = batch.reduce((n, s) => n + s.length, 0);
      if (spent + size > budget) return;
      spent += size;
      setBusy(true);
      let result: string[];
      try {
        result = await translateBatch(batch, lang, 'ro');
      } catch {
        result = batch;
      }
      if (gen !== generation || disposed) return;
      const ok = Array.isArray(result) && result.length === batch.length;
      // un lot de 3+ texte intoarse toate identice inseamna aproape sigur o eroare tacuta
      const allSame = ok && batch.length >= 3 && batch.every((s, i) => result[i] === s);
      if (!ok || allSame) {
        failures++;
        cooldownUntil = Date.now() + FAILURE_COOLDOWN_MS;
        spent -= size;
        if (failures < MAX_FAILURES) scheduleRetry();
        break;
      }
      failures = 0;
      batch.forEach((core, i) => {
        const tr = typeof result[i] === 'string' && result[i].trim() ? result[i] : core;
        if (tr === core) unchanged.add(core);
        else cache.set(cacheKey(core), tr);
      });
      persistCache();
      rest = rest.filter((t) => {
        if (!stillCurrent(t)) return false;
        const core = splitWhitespace(t.source).core;
        const hit = cache.get(cacheKey(core));
        if (hit === undefined) return true;
        if (t.kind === 'text') applyText(t.node, t.source, hit);
        else applyAttr(t.el, t.attr, t.source, hit);
        return false;
      });
    }
  }

  // ---- ciclul de lucru -------------------------------------------------------
  function scheduleRetry() {
    if (timer || disposed || lang === 'ro') return;
    timer = setTimeout(() => {
      timer = null;
      pendingAttrEls.clear();
      pending.add(root);
      void runFlush();
    }, FAILURE_COOLDOWN_MS + 50);
  }

  function schedule() {
    if (timer || disposed || lang === 'ro') return;
    timer = setTimeout(() => {
      timer = null;
      void runFlush();
    }, debounceMs);
  }

  function runFlush(): Promise<void> {
    if (running) return running;
    running = (async () => {
      try {
        while (!disposed && lang !== 'ro' && (pending.size || pendingAttrEls.size)) {
          const gen = generation;
          const nodes = Array.from(pending);
          const els = Array.from(pendingAttrEls);
          pending.clear();
          pendingAttrEls.clear();
          const targets = targetsFor(nodes, els);
          try {
            await translateTargets(targets, gen);
          } catch {
            /* ramane textul original */
          }
          if (Date.now() < cooldownUntil || failures >= MAX_FAILURES) break;
        }
      } finally {
        running = null;
        setBusy(false);
      }
    })();
    return running;
  }

  function onMutations(records: MutationRecord[]) {
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (r.type === 'characterData') {
        const n = r.target as Text;
        if (appliedText.get(n) !== n.nodeValue) pending.add(n);
      } else if (r.type === 'childList') {
        for (let j = 0; j < r.addedNodes.length; j++) pending.add(r.addedNodes[j]);
      } else if (r.type === 'attributes') {
        const el = r.target as Element;
        const a = appliedAttr.get(el);
        if (!r.attributeName || !a || a[r.attributeName] !== el.getAttribute(r.attributeName)) pendingAttrEls.add(el);
      }
    }
    if (pending.size || pendingAttrEls.size) schedule();
  }

  function stopObserving() {
    if (observer) observer.disconnect();
    observer = null;
    if (timer) clearTimeout(timer);
    timer = null;
    pending.clear();
    pendingAttrEls.clear();
  }

  return {
    setLang(next) {
      if (disposed || next === lang) return;
      generation++;
      stopObserving();
      const wasTranslated = lang !== 'ro';
      if (wasTranslated) restoreAll();
      lang = next;
      unchanged.clear();
      failures = 0;
      cooldownUntil = 0;
      setBusy(false);
      if (next === 'ro') {
        cache = new Map();
        return;
      }
      loadCache(next);
      observer = new MutationObserver(onMutations);
      observer.observe(root, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: TRANSLATABLE_ATTRS,
      });
      pending.add(root);
      schedule();
    },
    flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      return runFlush();
    },
    dispose() {
      disposed = true;
      generation++;
      stopObserving();
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = null;
    },
  };
}
