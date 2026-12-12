'use client';

// Pagina principala in stil „launcher" (doar pe telefon, ales din admin): versetul sus, rubricile dedesubt.
// Fara bara de sus; bara de jos ramane. Ultimul rand („Mai mult") deschide meniul complet (juridic, notificari, cont).

import React from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useNewsMenu } from '@/hooks/useNewsMenu';
import { buildMenuItems } from '@/lib/menuItems';
import LauncherIcon from '@/components/launcher/LauncherIcon';

const MORE: Record<string, string> = { de: 'Mehr', en: 'More', ro: 'Mai mult', ru: 'Ещё' };
const NEW_LABEL: Record<string, string> = { de: 'Neu', en: 'New', ro: 'Nou', ru: 'Новое' };

interface Props {
  verse: string;
  reference: string;
  enabledPages: Set<string>;
  /** Fara animatie: tot ecranul apare dintr-o data. */
  instant: boolean;
}

export default function LauncherHome({ verse, reference, enabledPages, instant: launcherInstant }: Props) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const news = useNewsMenu();
  const items = buildMenuItems(lang, enabledPages, news.visible);

  const size = verse.length > 170 ? 'text-[1.1rem]' : verse.length > 100 ? 'text-[1.28rem]' : 'text-[1.6rem]';
  const rise = (i: number) => (launcherInstant ? undefined : { animationDelay: `${0.32 + i * 0.05}s` });
  const riseClass = launcherInstant ? '' : 'launcher-rise';

  return (
    <main
      id="launcher-home"
      className="relative -mt-12 mx-auto flex min-h-screen w-full max-w-md flex-col px-7"
      style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 24px)', paddingBottom: '12px' }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-black/[0.05] to-transparent dark:from-white/[0.07]" />

      <section className={`${riseClass} pb-7 pt-10 text-center`} aria-label={reference}>
        <p className={`font-cinzel ${size} font-medium leading-[1.55] tracking-wide text-black dark:text-white`}>{verse}</p>
        <div className="mx-auto my-5 h-px w-10 bg-black/25 dark:bg-white/25" aria-hidden="true" />
        <p className="font-cinzel text-[0.8rem] font-semibold uppercase tracking-[0.24em] text-black/60 dark:text-white/60">{reference}</p>
      </section>

      <nav aria-label="Menu">
        <ul>
          {items.map((item, i) => (
            <li key={item.href} className={riseClass} style={rise(i)}>
              <Link href={item.href} className="flex min-h-[54px] items-center gap-5 rounded-2xl py-2.5 text-black transition-colors active:bg-black/[0.06] dark:text-white dark:active:bg-white/10">
                <LauncherIcon id={item.href} />
                <span className="text-[1.2rem] font-light tracking-wide">{item.label}</span>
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
              className="flex min-h-[54px] w-full items-center gap-5 rounded-2xl py-2.5 text-left text-black/70 transition-colors active:bg-black/[0.06] dark:text-white/70 dark:active:bg-white/10"
            >
              <LauncherIcon id="more" />
              <span className="text-[1.2rem] font-light tracking-wide">{MORE[lang]}</span>
            </button>
          </li>
        </ul>
      </nav>
    </main>
  );
}
