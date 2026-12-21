/**
 * Poarta de ascultare pentru vizitatori.
 *
 * Playerul (audioHub) întreabă `canListen(piesa)` înainte să pornească sunetul și,
 * dacă răspunsul e „nu", cheamă `blockedListen(piesa)` — care arată fereastra
 * „autentifică-te ca să asculți" (vezi `LoginRequiredModal`).
 *
 * Regulile vin din `page_settings` și sunt ținute într-un cache de modul,
 * umplut de `ListenGateSync` (montat în layout). Până se încarcă, vizitatorul
 * nu poate asculta (implicit sigur); cei cu cont pot mereu.
 */

import { isGuestMode } from '@/hooks/useGuestMode';
import { canListenWith, type GuestRules, type ListenTrack } from '@/lib/guestAccess';

export const LOGIN_REQUIRED_EVENT = 'radikal-login-required';

export interface LoginRequiredDetail {
  slug: string;
  href?: string;
  table?: string;
}

let rules: GuestRules | null = null;
const listeners = new Set<() => void>();

export function getGuestRules(): GuestRules | null {
  return rules;
}

export function setGuestRules(next: GuestRules | null): void {
  rules = next;
  listeners.forEach((fn) => fn());
}

export function subscribeGuestRules(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Sincron. Utilizator cu cont: true. Vizitator: după reguli; regulile încă neîncărcate: false. */
export function canListen(track: { slug: string; table?: string; href?: string }): boolean {
  return canListenWith(rules, isGuestMode(), track);
}

/** Arată vizitatorului fereastra de autentificare. Pentru cei cu cont nu face nimic. */
export function blockedListen(track: { slug: string; table?: string; href?: string }): void {
  if (typeof window === 'undefined' || !isGuestMode()) return;
  const detail: LoginRequiredDetail = { slug: track.slug, href: track.href, table: track.table };
  window.dispatchEvent(new CustomEvent<LoginRequiredDetail>(LOGIN_REQUIRED_EVENT, { detail }));
}

export type { ListenTrack };
