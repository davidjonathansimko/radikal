'use client';

// Launcher 04 — „Wednesday": prima pagina e o imagine mare cu data, referinta mare si versetul scris elegant pe ea,
// iar jos „Scroll down · Discover more". Derulezi si rubricile curg lin, una dupa alta.

import React, { useRef } from 'react';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { LOCALES, launcherImage, splitReference } from '@/lib/launcherBg';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const SCROLL: Record<string, { down: string; more: string }> = {
  de: { down: 'Nach unten', more: 'Mehr entdecken' },
  en: { down: 'Scroll down', more: 'Discover more' },
  ro: { down: 'Derulează', more: 'Descoperă mai mult' },
  ru: { down: 'Вниз', more: 'Узнать больше' },
};

export default function LauncherHero({ verse, reference, enabledPages, instant, bg }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const { src, tone } = launcherImage('hero', theme === 'light' ? 'light' : 'dark', bg);
  const menuRef = useRef<HTMLElement>(null);

  const { book, nums } = splitReference(reference);
  const date = new Date().toLocaleDateString(LOCALES[lang], { weekday: 'long', day: 'numeric', month: 'long' });
  const bookSize = book.length <= 8 ? 'text-[2.7rem]' : book.length <= 11 ? 'text-[2.15rem]' : book.length <= 16 ? 'text-[1.8rem]' : 'text-[1.45rem]';
  const long = verse.length > 220;
  const rise = (d: number) => (instant ? undefined : { animationDelay: `${d}s` });
  const riseClass = instant ? '' : 'launcher-rise';
  const toneClass = tone === 'dark' ? 'force-white-text text-white' : 'text-black';

  return (
    <div id="launcher-home" className="relative -mt-12">
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden">
        <Image src={src} alt="" fill priority quality={80} sizes="100vw" className="object-cover" style={{ objectPosition: '50% 40%' }} />
        <div aria-hidden="true" className={`absolute inset-0 ${tone === 'dark' ? 'bg-black/35' : 'bg-white/25'}`} />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-b from-transparent to-white dark:to-black" />

        <div className={`relative z-10 mx-auto w-full max-w-md px-7 pt-[18svh] ${toneClass}`}>
          <p className={`${riseClass} text-[0.72rem] font-medium uppercase tracking-[0.3em] opacity-80`} style={rise(0.05)}>
            {date}
          </p>
          <h1 className={`${riseClass} mt-4 break-words font-cinzel ${bookSize} font-semibold uppercase leading-[1.02] tracking-wide`} style={rise(0.15)}>
            {book}
          </h1>
          {nums && (
            <p className={`${riseClass} -mt-0.5 font-serif text-[2.5rem] italic leading-none opacity-90`} style={rise(0.25)}>
              {nums}
            </p>
          )}
          <div className={`${riseClass} my-5 h-px w-12 bg-current opacity-50`} style={rise(0.3)} aria-hidden="true" />
          <p
            className={`${riseClass} max-w-[20rem] font-serif text-[1.08rem] font-light italic leading-relaxed`}
            style={long ? { ...rise(0.35), display: '-webkit-box', WebkitLineClamp: 7, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : rise(0.35)}
          >
            {verse}
          </p>
        </div>

        {/* Butonul sta intr-un strat separat: animatia de intrare ar anula centrarea facuta cu `transform`. */}
        <div className="absolute inset-x-0 z-10 flex justify-center" style={{ bottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 14px)' }}>
          <button
            type="button"
            onClick={() => menuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className={`${riseClass} flex flex-col items-center gap-0.5 rounded-full px-5 py-2 text-black dark:text-white`}
            style={rise(0.6)}
          >
            <span className="text-[0.62rem] font-semibold uppercase tracking-[0.3em] opacity-70">{SCROLL[lang].down}</span>
            <svg className="h-5 w-5 animate-bounce" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
            <span className="text-[0.7rem] font-medium uppercase tracking-[0.24em]">{SCROLL[lang].more}</span>
          </button>
        </div>
      </section>

      <section ref={menuRef} className="mx-auto w-full max-w-md scroll-mt-3 px-7 pt-3 text-black dark:text-white" style={{ paddingBottom: 'calc(var(--mini-space, 0px) + 20px)' }}>
        <LauncherMenuList enabledPages={enabledPages} instant={instant} mode="reveal" />
      </section>
    </div>
  );
}
