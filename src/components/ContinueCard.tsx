'use client';

// Rand discret pe pagina principala: „Continua de unde ai ramas" (ultimul lucru ascultat, cu locul exact). Se vede doar cand
// playerul mic nu e pe ecran si doar daca optiunea e pornita din admin. Culoarea o mosteneste de la pagina.

import React, { useEffect, useMemo, useState } from 'react';
import { hub, useAudioHub, type ContinueRecord } from '@/lib/audioHub';
import { useUiSettings } from '@/lib/uiSettings';
import { useLanguage } from '@/hooks/useLanguage';
import { useTrackTitles } from '@/hooks/useTrackTitles';

const LABEL: Record<string, string> = { de: 'Weiter hören', en: 'Continue listening', ro: 'Continuă ascultarea', ru: 'Продолжить слушать' };

export default function ContinueCard({ className = '' }: { className?: string }) {
  const ui = useUiSettings();
  const s = useAudioHub();
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const [rec, setRec] = useState<ContinueRecord | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const read = () => setRec(hub.getContinue());
    read();
    window.addEventListener('radikal-continue', read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener('radikal-continue', read);
      window.removeEventListener('storage', read);
    };
  }, []);

  const tracks = useMemo(() => (rec ? [{ ...rec.track, lang }] : []), [rec, lang]);
  const titleOf = useTrackTitles(tracks, lang);
  if (!mounted || !ui.continueCard || ui.miniPlayer === 'off' || s.track || s.external || !rec) return null;
  const title = titleOf({ ...rec.track, lang }) || rec.track.title;
  const pct = Math.max(0, Math.min(100, Math.round(rec.ratio * 100)));

  return (
    <div className={className} data-testid="continue-card">
      <button
        type="button"
        onClick={() => { hub.requestExpand(); void hub.resumeContinue(); }}
        className="flex w-full items-center gap-3 rounded-2xl border border-current/20 px-3 py-2 text-left text-current transition-opacity active:opacity-60"
        style={{ minHeight: 0 }}
        aria-label={`${LABEL[lang]}: ${title}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-current/40" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.22em] opacity-60">{LABEL[lang]}</span>
          <span className="block truncate text-sm font-light">{title}</span>
          <span className="mt-1 block h-px w-full bg-current/15" aria-hidden="true">
            <span className="block h-px bg-current/70" style={{ width: `${pct}%` }} />
          </span>
        </span>
      </button>
    </div>
  );
}
