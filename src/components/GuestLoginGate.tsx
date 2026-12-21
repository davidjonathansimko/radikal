'use client';

// Pasul 2210001 — vizitatorul a ajuns la un articol: vede „gustul", dar ca să
// citească trebuie să aibă cont. Acoperă tot ecranul, inclusiv meniul.

import Link from 'next/link';
import UpLink from '@/components/content/UpLink';
import { useLanguage } from '@/hooks/useLanguage';
import { listMatcher } from '@/lib/navHistory';
import { useAnalyticsContext } from '@/components/AnalyticsProvider';
import { useEffect } from 'react';

const TEXTS: Record<string, { title: string; text: string; login: string; signup: string }> = {
  de: {
    title: 'Zum Weiterlesen anmelden',
    text: 'Gäste dürfen sich umsehen. Um diesen Beitrag zu lesen, melde dich an oder erstelle ein kostenloses Konto.',
    login: 'Anmelden',
    signup: 'Registrieren',
  },
  en: {
    title: 'Sign in to keep reading',
    text: 'Guests can look around. To read this post, sign in or create a free account.',
    login: 'Sign in',
    signup: 'Register',
  },
  ro: {
    title: 'Autentifică-te ca să continui',
    text: 'Vizitatorii pot răsfoi. Ca să citești această postare, autentifică-te sau creează un cont gratuit.',
    login: 'Autentificare',
    signup: 'Înregistrare',
  },
  ru: {
    title: 'Войдите, чтобы продолжить',
    text: 'Гости могут осматриваться. Чтобы прочитать эту запись, войдите или создайте бесплатный аккаунт.',
    login: 'Войти',
    signup: 'Регистрация',
  },
};

interface Props {
  backHref: string;
  backLabel: string;
  /** Adresa de baza a articolelor, ca sa stim daca inapoi duce la lista. Fara ea, „inapoi" duce exact la `backHref`. */
  articlePrefix?: string;
  /** `page` = intreaga pagina e inchisa vizitatorilor (nu doar citirea unui articol). */
  variant?: 'read' | 'page';
}

const PAGE_TEXTS: Record<string, { title: string; text: string }> = {
  de: {
    title: 'Nur für Mitglieder',
    text: 'Diese Seite ist Gästen nicht zugänglich. Melde dich an oder erstelle ein kostenloses Konto.',
  },
  en: {
    title: 'Members only',
    text: 'This page is not available to guests. Sign in or create a free account.',
  },
  ro: {
    title: 'Doar pentru membri',
    text: 'Această pagină nu este disponibilă vizitatorilor. Autentifică-te sau creează un cont gratuit.',
  },
  ru: {
    title: 'Только для участников',
    text: 'Эта страница недоступна гостям. Войдите или создайте бесплатный аккаунт.',
  },
};

export default function GuestLoginGate({ backHref, backLabel, articlePrefix, variant = 'read' }: Props) {
  const { language } = useLanguage();
  const { trackEvent } = useAnalyticsContext();
  const track = (action: string) => void trackEvent('guest_gate', 'conversion', action);

  useEffect(() => {
    track('shown');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const t = { ...(TEXTS[language] ?? TEXTS.de), ...(variant === 'page' ? PAGE_TEXTS[language] ?? PAGE_TEXTS.de : {}) };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-gate-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/95 text-black backdrop-blur-md dark:bg-black/95 dark:text-white"
    >
      {/* Marginile stau pe elementul interior: regula globala .fixed.z-[9999] anuleaza padding-ul celui exterior. */}
      <div className="mx-5 w-full max-w-md rounded-3xl border border-black/10 bg-black/[0.03] p-6 text-center dark:border-white/10 dark:bg-white/[0.04] sm:p-8">
        <h1 id="guest-gate-title" className="mb-4 font-cinzel text-2xl font-bold sm:text-3xl">
          {t.title}
        </h1>
        <p className="mb-8 text-base leading-relaxed text-black/70 dark:text-white/70">{t.text}</p>

        <div className="flex flex-col gap-3">
          <Link
            href="/auth/login"
            onClick={() => track('login_click')}
            className="btn-solid rounded-xl bg-black px-6 py-3 font-semibold text-white transition-opacity hover:opacity-80 dark:bg-white dark:text-black"
          >
            {t.login}
          </Link>
          <Link
            href="/auth/signup"
            onClick={() => track('signup_click')}
            className="rounded-xl border border-black/20 px-6 py-3 font-semibold transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
          >
            {t.signup}
          </Link>
          <UpLink
            href={backHref}
            match={articlePrefix ? listMatcher(backHref, articlePrefix) : undefined}
            className="mt-2 text-sm text-black/60 underline hover:text-black dark:text-white/60 dark:hover:text-white"
          >
            {backLabel}
          </UpLink>
        </div>
      </div>
    </div>
  );
}
