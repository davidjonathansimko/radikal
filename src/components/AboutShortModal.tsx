'use client';

// „Despre" in varianta scurta: un text linistit, scris din admin, care apare rand cu rand (fara sunet, fara poveste cinematografica).
// Se alege din admin in locul povestii „Entdecke radikal".

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

const CLOSE: Record<string, string> = { de: 'Schließen', en: 'Close', ro: 'Închide', ru: 'Закрыть' };

export default function AboutShortModal({ text, lang, onClose }: { text: string; lang: string; onClose: () => void }) {
  useBodyScrollLock(true);
  useBackClose(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return createPortal(
    <div className="force-white-text fixed inset-0 z-[9500] flex flex-col items-center justify-center bg-black px-8" role="dialog" aria-modal="true" aria-label="RADIKAL." data-testid="about-short">
      <button
        type="button"
        onClick={onClose}
        aria-label={CLOSE[lang] ?? CLOSE.de}
        className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-lg text-white"
        style={{ minHeight: 0, minWidth: 0, top: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
      >
        ✕
      </button>
      <div className="max-h-[80vh] w-full max-w-md overflow-y-auto text-center" style={{ scrollbarWidth: 'none' }}>
        {paragraphs.map((p, i) => (
          <p
            key={i}
            className={`launcher-rise ${i === 0 ? 'font-cinzel text-[1.35rem] font-semibold uppercase leading-snug tracking-[0.08em]' : 'font-verse text-[1.2rem] font-light italic leading-relaxed text-white/85'} ${i > 0 ? 'mt-7' : ''}`}
            style={{ animationDelay: `${0.3 + i * 0.9}s` }}
          >
            {p}
          </p>
        ))}
      </div>
    </div>,
    document.body,
  );
}
