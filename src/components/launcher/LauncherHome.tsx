'use client';

// Pagina principala in stil „launcher" (doar pe telefon, ales din admin): versetul sus, rubricile dedesubt.
// Fara bara de sus; bara de jos ramane. Ultimul rand („Mai mult") deschide meniul complet (juridic, notificari, cont).
// `compact` = Launcher 02: versetul mai mic si mai scund, ca rubricile sa ramana la vedere cu playerul mic deschis.

import React, { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useNewsMenu } from '@/hooks/useNewsMenu';
import { buildMenuItems } from '@/lib/menuItems';
import LauncherIcon from '@/components/launcher/LauncherIcon';

const MORE: Record<string, string> = { de: 'Mehr', en: 'More', ro: 'Mai mult', ru: 'Ещё' };
const NEW_LABEL: Record<string, string> = { de: 'Neu', en: 'New', ro: 'Nou', ru: 'Новое' };
const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

interface Props {
  verse: string;
  reference: string;
  enabledPages: Set<string>;
  /** Fara animatie: tot ecranul apare dintr-o data. */
  instant: boolean;
  compact?: boolean;
}

export default function LauncherHome({ verse, reference, enabledPages, instant, compact = false }: Props) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const news = useNewsMenu();
  const items = buildMenuItems(lang, enabledPages, news.visible);
  const [expanded, setExpanded] = useState(false);

  const n = verse.length;
  const size = compact
    ? n > 170 ? 'text-[0.88rem]' : n > 105 ? 'text-[0.97rem]' : 'text-[1.1rem]'
    : n > 170 ? 'text-[1.1rem]' : n > 100 ? 'text-[1.28rem]' : 'text-[1.6rem]';
  // Un verset foarte lung se prescurteaza (doar la Launcher 02) si se desface la atingere.
  const clamped = compact && n > 200 && !expanded;

  const rise = (i: number) => (instant ? undefined : { animationDelay: `${0.32 + i * 0.05}s` });
  const riseClass = instant ? '' : 'launcher-rise';
  const row = compact ? 'min-h-[44px] gap-4 py-1.5' : 'min-h-[54px] gap-5 py-2.5';
  const label = compact ? 'text-[1.08rem]' : 'text-[1.2rem]';

  return (
    <main
      id="launcher-home"
      className="relative -mt-12 mx-auto flex min-h-screen w-full max-w-md flex-col px-7"
      style={{ paddingTop: compact ? 'max(env(safe-area-inset-top, 0px), 14px)' : 'max(env(safe-area-inset-top, 0px), 24px)', paddingBottom: '12px' }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-black/[0.05] to-transparent dark:from-white/[0.07]" />

      <section className={`${riseClass} text-center ${compact ? 'pb-4 pt-8' : 'pb-7 pt-10'}`} aria-label={reference}>
        <p
          className={`font-cinzel ${size} font-medium tracking-wide text-black dark:text-white ${compact ? 'leading-[1.5]' : 'leading-[1.55]'}`}
          style={clamped ? { display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}
        >
          {verse}
        </p>
        {compact && n > 200 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={EXPAND[lang]}
            className="mx-auto mt-1 flex h-7 w-10 items-center justify-center text-black/50 dark:text-white/50"
          >
            <svg className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}
        <div className={`mx-auto h-px w-10 bg-black/25 dark:bg-white/25 ${compact ? 'my-3' : 'my-5'}`} aria-hidden="true" />
        <p className={`font-cinzel font-semibold uppercase tracking-[0.24em] text-black/60 dark:text-white/60 ${compact ? 'text-[0.72rem]' : 'text-[0.8rem]'}`}>{reference}</p>
      </section>

      <nav aria-label="Menu">
        <ul>
          {items.map((item, i) => (
            <li key={item.href} className={riseClass} style={rise(i)}>
              <Link href={item.href} className={`flex items-center rounded-2xl text-black transition-colors active:bg-black/[0.06] dark:text-white dark:active:bg-white/10 ${row}`}>
                <LauncherIcon id={item.href} className={compact ? 'h-6 w-6' : 'h-[26px] w-[26px]'} />
                <span className={`${label} font-light tracking-wide`}>{item.label}</span>
                {item.important && (
                  <span className="text-base font-semibold text-red-500" aria-label={NEW_LABEL[lang]}>
                    (!)
                  </span>
                )}
              </Link>
            </li>
          ))}
          <li className={riseClass} style={rise(items.length)}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('radikal-open-menu'))}
              className={`flex w-full items-center rounded-2xl text-left text-black/70 transition-colors active:bg-black/[0.06] dark:text-white/70 dark:active:bg-white/10 ${row}`}
            >
              <LauncherIcon id="more" className={compact ? 'h-6 w-6' : 'h-[26px] w-[26px]'} />
              <span className={`${label} font-light tracking-wide`}>{MORE[lang]}</span>
            </button>
          </li>
        </ul>
      </nav>
    </main>
  );
}
