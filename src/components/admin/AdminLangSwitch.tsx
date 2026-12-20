'use client';

/**
 * Alegerea limbii panoului de administrare (ro / de / en / ru).
 *
 * `ro` = textul original, neatins: nu se porneste niciun observer.
 * Pentru celelalte limbi, textele vizibile din containerul `[data-admin-root]`
 * se traduc pe loc la runtime (vezi `@/lib/adminAutoTranslate`), cu cache.
 * Alegerea se tine in localStorage (`radikalAdminLang`) si NU schimba limba site-ului public.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import {
  ADMIN_TR_LANGS,
  createAdminTranslator,
  readStoredLang,
  storeLang,
  type AdminTranslator,
  type AdminTrLang,
} from '@/lib/adminAutoTranslate';

const NATIVE_NAMES: Record<AdminTrLang, string> = {
  ro: 'Română',
  de: 'Deutsch',
  en: 'English',
  ru: 'Русский',
};

const BUSY_TEXT: Record<AdminTrLang, string> = {
  ro: 'Se traduce…',
  de: 'Wird übersetzt…',
  en: 'Translating…',
  ru: 'Перевод…',
};

export default function AdminLangSwitch() {
  const { translateBatch } = useTranslation();
  const batchRef = useRef(translateBatch);
  batchRef.current = translateBatch;

  const [lang, setLang] = useState<AdminTrLang>('ro');
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const translatorRef = useRef<AdminTranslator | null>(null);

  // citim alegerea salvata abia dupa montare (fara diferente de hidratare)
  useEffect(() => {
    setLang(readStoredLang());
  }, []);

  useEffect(() => {
    if (lang === 'ro' && !translatorRef.current) return;
    if (!translatorRef.current) {
      const wrap = wrapRef.current;
      const root = wrap ? wrap.closest('[data-admin-root]') || wrap.parentElement : null;
      if (!root) return;
      translatorRef.current = createAdminTranslator({
        root,
        translateBatch: (texts, target, source) => batchRef.current(texts, target, source),
        onBusyChange: setBusy,
      });
    }
    translatorRef.current.setLang(lang);
  }, [lang]);

  useEffect(() => {
    return () => {
      if (translatorRef.current) translatorRef.current.dispose();
      translatorRef.current = null;
    };
  }, []);

  const choose = (next: AdminTrLang) => {
    storeLang(next);
    setLang(next);
  };

  return (
    <div ref={wrapRef} data-no-translate className="flex items-center gap-3 text-xs">
      {busy && (
        <span role="status" className="text-black/50 dark:text-white/50">
          {BUSY_TEXT[lang]}
        </span>
      )}
      <div
        role="group"
        aria-label="Admin language"
        className="inline-flex items-center gap-0.5 rounded-lg border border-black/20 p-0.5 dark:border-white/20"
      >
        {ADMIN_TR_LANGS.map((code) => {
          const active = code === lang;
          return (
            <button
              key={code}
              type="button"
              onClick={() => choose(code)}
              aria-pressed={active}
              title={NATIVE_NAMES[code]}
              className={`rounded-md px-2 py-1 font-medium uppercase tracking-wide transition-colors ${
                active
                  ? 'bg-black/10 text-black dark:bg-white/15 dark:text-white'
                  : 'text-black/50 hover:bg-black/5 hover:text-black/80 dark:text-white/50 dark:hover:bg-white/5 dark:hover:text-white/80'
              }`}
            >
              {code}
            </button>
          );
        })}
      </div>
    </div>
  );
}
