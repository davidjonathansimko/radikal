'use client';

// Vizitatorul a apasat „asculta", dar fara cont nu are voie: ii aratam aceeasi
// invitatie la autentificare ca la citirea unui articol (vezi GuestLoginGate).
// Se deschide la evenimentul `radikal-login-required` (vezi `blockedListen`).

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useAnalyticsContext } from '@/components/AnalyticsProvider';
import { LOGIN_REQUIRED_EVENT } from '@/lib/listenGate';

const TEXTS: Record<string, { title: string; text: string; login: string; cancel: string }> = {
  de: {
    title: 'Zum Anhören anmelden',
    text: 'Gäste dürfen sich umsehen. Um diesen Beitrag anzuhören, melde dich an oder erstelle ein kostenloses Konto.',
    login: 'Anmelden',
    cancel: 'Abbrechen',
  },
  en: {
    title: 'Sign in to listen',
    text: 'Guests can look around. To listen to this post, sign in or create a free account.',
    login: 'Sign in',
    cancel: 'Cancel',
  },
  ro: {
    title: 'Autentifică-te ca să asculți',
    text: 'Vizitatorii pot răsfoi. Ca să asculți această postare, autentifică-te sau creează un cont gratuit.',
    login: 'Autentificare',
    cancel: 'Anulează',
  },
  ru: {
    title: 'Войдите, чтобы слушать',
    text: 'Гости могут осматриваться. Чтобы прослушать эту запись, войдите или создайте бесплатный аккаунт.',
    login: 'Войти',
    cancel: 'Отмена',
  },
};

export default function LoginRequiredModal() {
  const { language } = useLanguage();
  const { trackEvent } = useAnalyticsContext();
  const [open, setOpen] = useState(false);
  const t = TEXTS[language] ?? TEXTS.de;

  const track = useCallback((action: string) => void trackEvent('guest_gate', 'conversion', action), [trackEvent]);

  useEffect(() => {
    const show = () => {
      setOpen(true);
      track('listen_shown');
    };
    window.addEventListener(LOGIN_REQUIRED_EVENT, show);
    return () => window.removeEventListener(LOGIN_REQUIRED_EVENT, show);
  }, [track]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-required-title"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      {/* Marginile stau pe elementul interior: regula globala .fixed.z-[9999] anuleaza padding-ul celui exterior. */}
      <div
        className="mx-5 w-full max-w-md rounded-3xl border border-black/10 bg-white p-6 text-center text-black dark:border-white/10 dark:bg-black dark:text-white sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="login-required-title" className="mb-4 font-cinzel text-2xl font-bold">
          {t.title}
        </h2>
        <p className="mb-8 text-base leading-relaxed text-black/70 dark:text-white/70">{t.text}</p>
        <div className="flex flex-col gap-3">
          <Link
            href="/auth/login"
            onClick={() => {
              track('listen_login_click');
              setOpen(false);
            }}
            className="btn-solid rounded-xl bg-black px-6 py-3 font-semibold text-white transition-opacity hover:opacity-80 dark:bg-white dark:text-black"
          >
            {t.login}
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl border border-black/20 px-6 py-3 font-semibold transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
