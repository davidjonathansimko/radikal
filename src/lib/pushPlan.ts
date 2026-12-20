// Pasul 201226 — logica pura a notificarilor push: grupare, amanare pentru traduceri, textul fiecarei notificari.
// Fara acces la baza de date sau la web-push, ca sa poata fi testata direct.

import type { Kind, PLang } from '@/lib/pushContent';

/** Mai mult de atat intr-o fereastra => o singura notificare grupata. */
export const GROUP_THRESHOLD = 3;
export const GROUP_WINDOW_MS = 10 * 60 * 1000;
/** Cat asteapta un element al carui text nu exista in toate limbile, inainte sa plece cu textul disponibil. */
export const TRANSLATION_GRACE_MS = 10 * 60 * 1000;

export function clip(s: string, n = 110): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}\u2026` : t;
}

/** Versetul zilei e unul pe zi: nu se grupeaza niciodata. */
export function shouldGroup(kind: Kind, totalInWindow: number): boolean {
  return kind !== 'verse' && totalInWindow > GROUP_THRESHOLD;
}

/** Elementul poate pleca: are toate limbile sau a trecut perioada de gratie (fara data = imediat). */
export function isDue(publishedAt: string | null | undefined, now: number, graceMs = TRANSLATION_GRACE_MS): boolean {
  if (!publishedAt) return true;
  const t = Date.parse(publishedAt);
  if (Number.isNaN(t)) return true;
  return now - t >= graceMs;
}

/** Textul in limba abonatului; daca lipseste, germana, apoi romana. */
export function pickText(texts: Record<PLang, string | null>, lang: PLang): string {
  return texts[lang] || texts.de || texts.ro || '';
}

export const LIST_URL: Record<Kind, string> = {
  blogs: '/blogs',
  marturii: '/marturii',
  reels: '/blogs?reels=1',
  andacht: '/andacht',
  copii: '/copii',
  verse: '/verset',
};

type RuForms = [string, string, string];

function ruForm(n: number, f: RuForms): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return f[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return f[1];
  return f[2];
}

// Romana: de la 20 in sus (si la sute rotunde) numeralul cere „de".
const roDe = (n: number) => (n % 100 === 0 || n % 100 >= 20 ? ' de' : '');

const RU: Record<Kind, RuForms> = {
  blogs: ['новая статья', 'новые статьи', 'новых статей'],
  marturii: ['новое свидетельство', 'новых свидетельства', 'новых свидетельств'],
  reels: ['новый рилс', 'новых рилса', 'новых рилсов'],
  andacht: ['новое размышление', 'новых размышления', 'новых размышлений'],
  copii: ['новый материал для детей', 'новых материала для детей', 'новых материалов для детей'],
  verse: ['новый стих', 'новых стиха', 'новых стихов'],
};

const DE: Record<Kind, string> = {
  blogs: 'neue Blogs', marturii: 'neue Zeugnisse', reels: 'neue Reels', andacht: 'neue Andachten',
  copii: 'neue Beiträge für Kinder', verse: 'neue Verse',
};
const EN: Record<Kind, string> = {
  blogs: 'new blogs', marturii: 'new testimonies', reels: 'new reels', andacht: 'new devotions',
  copii: 'new items for children', verse: 'new verses',
};
const RO: Record<Kind, string> = {
  blogs: 'bloguri noi', marturii: 'mărturii noi', reels: 'reels noi', andacht: 'meditații noi',
  copii: 'conținuturi noi pentru copii', verse: 'versete noi',
};

/** „10 neue Zeugnisse" in limba abonatului. */
export function groupTitle(kind: Kind, count: number, lang: PLang): string {
  if (lang === 'en') return `${count} ${EN[kind]}`;
  if (lang === 'ro') {
    // „20 de mărturii noi" — „de" vine dupa numeral, inaintea substantivului
    const [noun, ...rest] = RO[kind].split(' ');
    return `${count}${roDe(count)} ${noun} ${rest.join(' ')}`;
  }
  if (lang === 'ru') return `${count} ${ruForm(count, RU[kind])}`;
  return `${count} ${DE[kind]}`;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  kind: Kind;
  group: boolean;
  /** Un grup care inlocuieste grupul anterior (acelasi tag) se actualizeaza fara sa sune din nou. */
  renotify: boolean;
}

export function itemPayload(kind: Kind, id: string, title: string, body: string, url: string): PushPayload {
  return { title, body, url, tag: `radikal-${kind}-${id}`, kind, group: false, renotify: true };
}

export function groupPayload(kind: Kind, count: number, bodies: string[], lang: PLang): PushPayload {
  const body = clip(bodies.filter(Boolean).join(' \u00b7 '));
  return {
    title: groupTitle(kind, count, lang),
    body,
    url: LIST_URL[kind],
    tag: `radikal-${kind}-group`,
    kind,
    group: true,
    renotify: false,
  };
}
