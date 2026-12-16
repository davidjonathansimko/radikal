'use client';

// Launcher 05 — „It's Friday": imagine pe tot ecranul, referinta mare scrisa pe verticala in dreapta,
// iar in stanga versetul scurt si lista rubricilor. Nu se deruleaza daca totul incape.

import React, { useState } from 'react';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { LOCALES, launcherImage } from '@/lib/launcherBg';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

export default function LauncherVertical({ verse, reference, enabledPages, instant, bg }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const { src, tone } = launcherImage('vertical', theme === 'light' ? 'light' : 'dark', bg);
  const [open, setOpen] = useState(false);

  const date = new Date().toLocaleDateString(LOCALES[lang], { weekday: 'long', day: 'numeric', month: 'long' });
  const title = reference.toUpperCase();
  const titleSize = title.length <= 15 ? 'text-[2.3rem]' : title.length <= 21 ? 'text-[1.75rem]' : 'text-[1.35rem]';
  const long = verse.length > 120;
  const toneClass = tone === 'dark' ? 'force-white-text text-white' : 'text-black';
  const riseClass = instant ? '' : 'launcher-rise';

  return (
    // Inaltimea = ecranul intreg; marginile negative anuleaza spatiul rezervat de layout pentru bara de sus si cea de jos.
    <div id="launcher-home" className="relative -mt-12 -mb-24 overflow-hidden" style={{ height: '100svh' }}>
      <Image src={src} alt="" fill priority quality={80} sizes="100vw" className="object-cover" style={{ objectPosition: '55% 50%' }} />
      <div aria-hidden="true" className={`absolute inset-0 ${tone === 'dark' ? 'bg-gradient-to-r from-black/65 via-black/30 to-black/15' : 'bg-gradient-to-r from-white/70 via-white/35 to-white/15'}`} />

      <div className={`relative z-10 mx-auto flex h-full w-full max-w-md ${toneClass}`}>
        <div
          className="scrollbar-hide flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain pl-7 pr-2 pt-[calc(env(safe-area-inset-top,0px)+14px)]"
          style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 10px)', scrollbarWidth: 'none' }}
        >
          <p className={`${riseClass} text-[0.68rem] font-medium uppercase tracking-[0.28em] opacity-75`}>{date}</p>
          <p
            className={`${riseClass} mt-2 max-w-[15rem] font-serif text-[0.95rem] font-light italic leading-snug`}
            style={long && !open ? { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden', animationDelay: instant ? undefined : '0.1s' } : { animationDelay: instant ? undefined : '0.1s' }}
          >
            {verse}
          </p>
          {long && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={EXPAND[lang]} className="mt-0.5 flex h-6 w-9 items-center text-current opacity-70">
              <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
          <div className="mt-auto pt-4">
            <LauncherMenuList enabledPages={enabledPages} instant={instant} mode="intro" size="sm" startDelay={0.25} />
          </div>
        </div>

        {/* Referinta pe verticala, citita de jos in sus, ca pe afisele de launcher. */}
        <div className={`${riseClass} shrink-0 self-start pb-6 pr-4 pt-[calc(env(safe-area-inset-top,0px)+14px)]`} style={{ maxHeight: '62%', animationDelay: instant ? undefined : '0.2s' }}>
          <p
            className={`select-none font-cinzel ${titleSize} font-light tracking-[0.2em]`}
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', maxHeight: '100%' }}
            aria-hidden="true"
          >
            {title}
          </p>
        </div>
      </div>
    </div>
  );
}
