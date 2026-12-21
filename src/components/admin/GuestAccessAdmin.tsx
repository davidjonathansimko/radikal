'use client';

// „Acces vizitatori": un singur loc pentru tot ce pot face cei care intra fara cont.
//   1. comutatorul general „pot intra" (butonul „Continuă ca vizitator")
//   2. comutatorul general „pot citi și asculta articole"
//   3. lista paginilor, fiecare cu propriul comutator pentru vizitatori
// Fara nimic schimbat, totul merge ca inainte. Regulile se verifica doar in browser.

import { useEffect, useMemo, useState } from 'react';
import {
  fetchEnabledPages,
  fetchGuestRules,
  setGuestAllowed,
  setGuestPageAllowed,
  setGuestReadAllowed,
} from '@/lib/pageSettings';
import {
  DEFAULT_GUEST_RULES,
  GUEST_PAGES,
  guestPageState,
  type GuestPageId,
  type GuestRules,
} from '@/lib/guestAccess';

const GLOBALLY_TOGGLABLE = ['andacht', 'copii', 'verset', 'news', 'reels'];

function Switch({ on, disabled, label, onClick }: { on: boolean; disabled?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${
        on ? 'border-emerald-500 bg-emerald-500' : 'border-black/20 bg-black/10 dark:border-white/20 dark:bg-white/10'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}
      />
    </button>
  );
}

interface Props {
  onSummary: (text: string) => void;
  onNote: (text: string) => void;
  onError: (text: string) => void;
}

export default function GuestAccessAdmin({ onSummary, onNote, onError }: Props) {
  const [rules, setRules] = useState<GuestRules | null>(null);
  const [enabledPages, setEnabledPages] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchGuestRules().then((r) => alive && setRules(r ?? DEFAULT_GUEST_RULES));
    void fetchEnabledPages().then((s) => alive && setEnabledPages(s));
    return () => {
      alive = false;
    };
  }, []);

  const current = rules ?? DEFAULT_GUEST_RULES;
  const blockedCount = GUEST_PAGES.filter((p) => current.pages[p.id] === false).length;

  useEffect(() => {
    onSummary(
      `Intrare: ${current.access ? 'permisă' : 'doar cu cont'} · Articole: ${current.read ? 'pot citi/asculta' : 'cer cont'} · Pagini închise: ${blockedCount}`,
    );
  }, [current.access, current.read, blockedCount, onSummary]);

  const stateOf = useMemo(
    () => (id: GuestPageId): { text: string; tone: 'ok' | 'warn' | 'off' } => {
      if (GLOBALLY_TOGGLABLE.includes(id) && !enabledPages.has(id)) {
        return { text: 'Pagina este oprită pentru toți (din Pagini)', tone: 'off' };
      }
      const s = guestPageState(current, id);
      if (s === 'blocked') return { text: 'Vizitatorii văd ecranul „autentifică-te”', tone: 'warn' };
      if (!current.access) return { text: 'Deschisă, dar vizitatorii nu pot intra în aplicație (comutatorul general)', tone: 'off' };
      if (s === 'list-only') return { text: 'Vizitatorii văd lista; articolele și ascultarea cer cont', tone: 'warn' };
      return { text: 'Vizitatorii pot intra', tone: 'ok' };
    },
    [current, enabledPages],
  );

  const save = async (key: string, run: () => Promise<{ ok: boolean; error?: string }>, apply: () => void, okNote: string) => {
    setBusy(key);
    onError('');
    const res = await run();
    if (res.ok) {
      apply();
      onNote(okNote);
    } else {
      onError(`Nu am putut schimba: ${res.error}`);
    }
    setBusy(null);
  };

  const toggleAccess = () => {
    const next = !current.access;
    void save(
      'access',
      () => setGuestAllowed(next),
      () => setRules({ ...current, access: next }),
      next ? 'Vizitatorii pot intra fără cont.' : 'Doar cei cu cont pot intra.',
    );
  };

  const toggleRead = () => {
    const next = !current.read;
    void save(
      'read',
      () => setGuestReadAllowed(next),
      () => setRules({ ...current, read: next }),
      next
        ? 'Vizitatorii pot citi și asculta bloguri, mărturii și textele pentru copii.'
        : 'Vizitatorii văd listele, dar pentru a citi sau asculta trebuie să se autentifice.',
    );
  };

  const togglePage = (id: GuestPageId) => {
    const next = current.pages[id] === false;
    void save(
      `page:${id}`,
      () => setGuestPageAllowed(id, next),
      () => setRules({ ...current, pages: { ...current.pages, [id]: next } }),
      next ? 'Pagina este deschisă vizitatorilor.' : 'Pagina este închisă vizitatorilor.',
    );
  };

  const loading = rules === null;
  const toneClass = { ok: 'text-emerald-600 dark:text-emerald-400', warn: 'text-amber-600 dark:text-amber-400', off: 'text-black/50 dark:text-white/50' };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-black/10 p-4 dark:border-white/10">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-black dark:text-white">Vizitatorii pot intra</p>
            <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
              {current.access
                ? 'Ecranul de intrare arată butonul „Continuă ca vizitator”.'
                : 'Ecranul de intrare oferă doar autentificare și înregistrare.'}
            </p>
          </div>
          <Switch on={current.access} disabled={loading || busy === 'access'} label="Vizitatorii pot intra" onClick={toggleAccess} />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-black/10 pt-3 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-black dark:text-white">Vizitatorii pot citi și asculta articole</p>
            <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
              {current.read
                ? 'Bloguri, mărturii și pagina pentru copii se citesc și se ascultă și fără cont.'
                : 'Vizitatorii văd listele, dar la un articol sau la „ascultă” apare invitația de autentificare.'}
            </p>
          </div>
          <Switch on={current.read} disabled={loading || busy === 'read'} label="Vizitatorii pot citi și asculta articole" onClick={toggleRead} />
        </div>
      </div>

      <div className="rounded-xl border border-black/10 p-4 dark:border-white/10">
        <p className="text-sm font-semibold text-black dark:text-white">Pagini deschise vizitatorilor</p>
        <p className="mt-0.5 text-xs text-black/55 dark:text-white/55">
          Oprit = vizitatorul vede ecranul de autentificare, iar pagina dispare din meniul lui. Pagina principală, autentificarea și paginile legale rămân mereu deschise.
        </p>
        <ul className="mt-3 divide-y divide-black/10 dark:divide-white/10">
          {GUEST_PAGES.map((p) => {
            const st = stateOf(p.id);
            return (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-black dark:text-white">{p.label}</p>
                  <p className={`mt-0.5 text-xs ${toneClass[st.tone]}`}>{st.text}</p>
                </div>
                <Switch
                  on={current.pages[p.id] !== false}
                  disabled={loading || busy === `page:${p.id}`}
                  label={`Vizitatorii pot deschide ${p.label}`}
                  onClick={() => togglePage(p.id)}
                />
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-black/50 dark:text-white/50">
          Atenție: regulile se aplică în aplicație (în browser), nu pe server.
        </p>
      </div>
    </div>
  );
}
