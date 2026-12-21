/**
 * Pasul 2708018 — pagini pornite sau oprite.
 *
 * O pagină oprită nu se vede de nimeni: nici în meniu, nici pe adresa ei.
 * „Tägliche Andacht" și „Pentru copii" încep oprite, ca să nu apară goale pe
 * site înainte să scrii ceva în ele.
 *
 * Dacă tabelul `page_settings` nu există încă, totul răspunde „oprit" — deci
 * nimic nu apare din greșeală.
 */

import { getSupabaseClient } from '@/lib/supabase';
import { isGuestMode } from '@/hooks/useGuestMode';
import {
  GUEST_PAGE_PREFIX,
  applyGuestRulesToEnabled,
  parseGuestRules,
  type GuestRules,
  type PageSettingRow,
} from '@/lib/guestAccess';

export type TogglablePage = 'andacht' | 'copii' | 'verset' | 'news' | 'reels';

/**
 * Ce pagini sunt pornite acum.
 * Pentru un vizitator, paginile pe care adminul i le-a blocat dispar din set
 * (și apar ca `guest_blocked:<id>`), deci meniul, prima pagină și căutarea le ascund.
 */
export async function fetchEnabledPages(): Promise<Set<string>> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('page_settings')
      .select('page_id, enabled');
    if (error || !data) return new Set();
    const rows = data as PageSettingRow[];
    const enabled = new Set(rows.filter((r) => r.enabled).map((r) => r.page_id));
    return isGuestMode() ? applyGuestRulesToEnabled(enabled, parseGuestRules(rows)) : enabled;
  } catch {
    return new Set();
  }
}

/** Toate regulile pentru vizitatori, dintr-o singură interogare. `null` = nu am putut citi. */
export async function fetchGuestRules(): Promise<GuestRules | null> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('page_settings')
      .select('page_id, enabled');
    if (error || !data) return null;
    return parseGuestRules(data as PageSettingRow[]);
  } catch {
    return null;
  }
}

/** Vizitatorii pot deschide pagina asta? (rând `guest_page:<id>`) */
export async function setGuestPageAllowed(pageId: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await getSupabaseClient()
      .from('page_settings')
      .upsert(
        { page_id: `${GUEST_PAGE_PREFIX}${pageId}`, enabled, updated_at: new Date().toISOString() },
        { onConflict: 'page_id' },
      );
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'eroare' };
  }
}

/** Pasul 2210001 — se poate intra ca vizitator? Fara rand salvat = da. */
export async function fetchGuestAllowed(): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('page_settings')
      .select('enabled')
      .eq('page_id', 'guest_access')
      .maybeSingle();
    if (error || !data) return true;
    return Boolean((data as { enabled: boolean }).enabled);
  } catch {
    return true;
  }
}

export async function setGuestAllowed(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await getSupabaseClient()
      .from('page_settings')
      .upsert(
        { page_id: 'guest_access', enabled, updated_at: new Date().toISOString() },
        { onConflict: 'page_id' },
      );
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'eroare' };
  }
}

/** Pasul 2210007 — pot vizitatorii sa citeasca articole? Fara rand salvat = nu. */
export async function fetchGuestReadAllowed(): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseClient()
      .from('page_settings')
      .select('enabled')
      .eq('page_id', 'guest_read')
      .maybeSingle();
    if (error || !data) return false;
    return Boolean((data as { enabled: boolean }).enabled);
  } catch {
    return false;
  }
}

export async function setGuestReadAllowed(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await getSupabaseClient()
      .from('page_settings')
      .upsert(
        { page_id: 'guest_read', enabled, updated_at: new Date().toISOString() },
        { onConflict: 'page_id' },
      );
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'eroare' };
  }
}

export async function isPageEnabled(pageId: TogglablePage): Promise<boolean> {
  const on = await fetchEnabledPages();
  return on.has(pageId);
}

export async function setPageEnabled(
  pageId: TogglablePage,
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await getSupabaseClient()
      .from('page_settings')
      .upsert(
        { page_id: pageId, enabled, updated_at: new Date().toISOString() },
        { onConflict: 'page_id' },
      );
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'eroare' };
  }
}
