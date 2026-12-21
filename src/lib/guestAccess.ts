/**
 * Acces vizitatori — logica pură (fără React, fără Supabase), ca să poată fi testată.
 *
 * Regulile stau în tabelul `page_settings`:
 *   `guest_access`        = vizitatorii pot intra (fără rând = da)
 *   `guest_read`          = vizitatorii pot citi / asculta articole (fără rând = nu)
 *   `guest_page:<pageId>` = vizitatorii pot deschide pagina (fără rând = da)
 *
 * Fără nimic configurat, totul se comportă exact ca înainte.
 * Atenție: verificarea este doar în browser (nu există sesiune pe server).
 */

import { ANDACHT_SOURCE, BLOG_SOURCE, COPII_SOURCE, TESTIMONY_SOURCE } from '@/components/article/articleSource';

export const GUEST_ACCESS_ROW = 'guest_access';
export const GUEST_READ_ROW = 'guest_read';
export const GUEST_PAGE_PREFIX = 'guest_page:';
/** Marcaj pus în setul „pagini pornite", cât timp un vizitator are pagina blocată (vezi `applyGuestRulesToEnabled`). */
export const GUEST_BLOCKED_PREFIX = 'guest_blocked:';

export type GuestPageId =
  | 'blogs'
  | 'marturii'
  | 'andacht'
  | 'copii'
  | 'verset'
  | 'reels'
  | 'about'
  | 'news'
  | 'contact'
  | 'stellen'
  | 'bookmarks';

export interface GuestPageDef {
  id: GuestPageId;
  /** Prefixul adresei: pagina și tot ce e sub ea. */
  path: string;
  /** Numele din panoul de admin. */
  label: string;
}

/** Paginile pe care adminul le poate închide vizitatorilor. Home, login și paginile legale rămân mereu deschise. */
export const GUEST_PAGES: GuestPageDef[] = [
  { id: 'blogs', path: '/blogs', label: 'Blogs (listă + articole)' },
  { id: 'marturii', path: '/marturii', label: 'Zeugnisse / Mărturii' },
  { id: 'andacht', path: '/andacht', label: 'Tägliche Andacht' },
  { id: 'copii', path: '/copii', label: 'Pentru copii' },
  { id: 'verset', path: '/verset', label: 'Vers des Tages' },
  { id: 'reels', path: '/reels', label: 'Reels' },
  { id: 'about', path: '/about', label: 'Despre / About' },
  { id: 'news', path: '/news', label: 'News' },
  { id: 'contact', path: '/contact', label: 'Kontakt' },
  { id: 'stellen', path: '/stellen', label: 'Meine Stellen (pasaje marcate)' },
  { id: 'bookmarks', path: '/bookmarks', label: 'Postări apreciate' },
];

/** Paginile cu articole: acolo citirea/ascultarea depinde și de comutatorul general „citire". */
export type ContentPageId = 'blogs' | 'marturii' | 'andacht' | 'copii';

/** Același adevăr ca pagina de articol: dacă articolul cere cont pentru vizitator. */
export const READ_NEEDS_LOGIN: Record<ContentPageId, boolean> = {
  blogs: BLOG_SOURCE.requiresLogin,
  marturii: TESTIMONY_SOURCE.requiresLogin,
  andacht: ANDACHT_SOURCE.requiresLogin,
  copii: COPII_SOURCE.requiresLogin,
};

export interface GuestRules {
  access: boolean;
  read: boolean;
  /** `false` = blocat explicit; lipsa unei chei = permis. */
  pages: Partial<Record<string, boolean>>;
}

export const DEFAULT_GUEST_RULES: GuestRules = { access: true, read: false, pages: {} };

export interface PageSettingRow {
  page_id: string;
  enabled: boolean;
}

export function parseGuestRules(rows: PageSettingRow[] | null | undefined): GuestRules {
  const rules: GuestRules = { access: true, read: false, pages: {} };
  for (const r of rows ?? []) {
    if (!r || typeof r.page_id !== 'string') continue;
    if (r.page_id === GUEST_ACCESS_ROW) rules.access = Boolean(r.enabled);
    else if (r.page_id === GUEST_READ_ROW) rules.read = Boolean(r.enabled);
    else if (r.page_id.startsWith(GUEST_PAGE_PREFIX)) rules.pages[r.page_id.slice(GUEST_PAGE_PREFIX.length)] = Boolean(r.enabled);
  }
  return rules;
}

const plain = (p: string) => p.split(/[?#]/)[0].replace(/\/+$/, '') || '/';

/** Ce pagină configurabilă este adresa asta? `null` = pagină mereu deschisă (home, auth, legal, admin…). */
export function pageIdForPath(pathname: string | null | undefined): GuestPageId | null {
  if (!pathname) return null;
  const p = plain(pathname);
  for (const def of GUEST_PAGES) {
    if (p === def.path || p.startsWith(`${def.path}/`)) return def.id;
  }
  return null;
}

export function guestPageAllowed(rules: GuestRules, id: string | null): boolean {
  return id === null || rules.pages[id] !== false;
}

export function guestPathAllowed(rules: GuestRules, pathname: string | null | undefined): boolean {
  return guestPageAllowed(rules, pageIdForPath(pathname));
}

/** Vizitatorul poate citi/asculta articole din pagina asta? (pagină deschisă ȘI, dacă articolul cere cont, citirea permisă) */
export function guestMayRead(rules: GuestRules, id: ContentPageId): boolean {
  return guestPageAllowed(rules, id) && (rules.read || !READ_NEEDS_LOGIN[id]);
}

export type GuestPageState = 'blocked' | 'list-only' | 'open';

/** Starea efectivă pentru un vizitator (folosită în admin). */
export function guestPageState(rules: GuestRules, id: GuestPageId): GuestPageState {
  if (!guestPageAllowed(rules, id)) return 'blocked';
  if (id in READ_NEEDS_LOGIN && READ_NEEDS_LOGIN[id as ContentPageId] && !rules.read) return 'list-only';
  return 'open';
}

/**
 * Pentru un vizitator, paginile blocate dispar din setul „pagini pornite" (meniu, pagina principală, căutare)
 * și primesc marcajul `guest_blocked:<id>` (pentru paginile care nu apar în set: Blogs, Mărturii, Despre, Kontakt…).
 */
export function applyGuestRulesToEnabled(enabled: Set<string>, rules: GuestRules): Set<string> {
  const out = new Set(enabled);
  for (const def of GUEST_PAGES) {
    if (rules.pages[def.id] === false) {
      out.delete(def.id);
      out.add(`${GUEST_BLOCKED_PREFIX}${def.id}`);
    }
  }
  return out;
}

export interface ListenTrack {
  slug: string;
  table?: string;
  href?: string;
}

const CONTENT_IDS: ContentPageId[] = ['blogs', 'marturii', 'andacht', 'copii'];

/** Din ce rubrică este piesa? Adresa are prioritate, apoi tabelul, apoi prefixul slug-ului; necunoscut = blog (cel mai strict). */
export function contentPageForTrack(track: ListenTrack): ContentPageId {
  const byHref = pageIdForPath(track.href);
  if (byHref && (CONTENT_IDS as string[]).includes(byHref)) return byHref as ContentPageId;
  if (track.table === 'testimonies') return 'marturii';
  if (track.table === 'blog_posts') return 'blogs';
  const slug = track.slug ?? '';
  if (slug.startsWith('m-')) return 'marturii';
  if (slug.startsWith('andacht-')) return 'andacht';
  if (slug.startsWith('copii-')) return 'copii';
  return 'blogs';
}

/**
 * Pur: are voie sa asculte? Utilizatorii cu cont: mereu da.
 * Vizitator: doar dacă regulile sunt încărcate și îi permit citirea acelei rubrici; până atunci: nu.
 */
export function canListenWith(rules: GuestRules | null, isGuest: boolean, track: ListenTrack): boolean {
  if (!isGuest) return true;
  if (!rules) return false;
  return guestMayRead(rules, contentPageForTrack(track));
}
