'use client';

// Launcher 06 — fundal pastel din ceata, cu capitolul si versetul („3:16") mare si subtire, ca un ceas de launcher,
// versetul dedesubt si rubricile pe o singura coloana. Nu se deruleaza daca totul incape.

import React, { useState } from 'react';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { LOCALES, launcherImage, splitReference } from '@/lib/launcherBg';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

export default function LauncherWallpaper({ verse, reference, enabledPages, instant, bg }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const { src, tone } = launcherImage('wallpaper', theme === 'light' ? 'light' : 'dark', bg);
  const [open, setOpen] = useState(false);

  const { book, nums } = splitReference(reference);
  const date = new Date().toLocaleDateString(LOCALES[lang], { weekday: 'short', day: 'numeric', month: 'short' });
  const big = nums || book;
  const bigSize = big.length <= 5 ? 'text-[5.4rem]' : big.length <= 8 ? 'text-[4rem]' : 'text-[2.8rem]';
  const long = verse.length > 150;
  const toneClass = tone === 'dark' ? 'force-white-text text-white' : 'text-black';
  const riseClass = instant ? '' : 'launcher-rise';
  const rise = (d: number) => (instant ? undefined : { animationDelay: `${d}s` });

  return (
    <div id="launcher-home" className="relative -mt-12 -mb-24 overflow-hidden" style={{ height: '100svh' }}>
      <Image src={src} alt="" fill priority quality={80} sizes="100vw" className="object-cover" style={{ objectPosition: '50% 35%' }} />
      <div aria-hidden="true" className={`absolute inset-0 ${tone === 'dark' ? 'bg-gradient-to-b from-black/20 via-black/25 to-black/50' : 'bg-gradient-to-b from-white/10 via-white/20 to-white/40'}`} />

      <div
        className={`scrollbar-hide relative z-10 mx-auto flex h-full w-full max-w-md flex-col overflow-y-auto overscroll-contain px-7 pt-[calc(env(safe-area-inset-top,0px)+10px)] ${toneClass}`}
        style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 10px)', scrollbarWidth: 'none' }}
      >
        <div className={riseClass} style={rise(0.05)}>
          <p className={`font-sans ${bigSize} font-extralight leading-[0.95] tracking-tight`}>{big}</p>
          <p className="mt-1.5 text-[0.9rem] font-medium tracking-wide opacity-80">
            {nums ? `${book} · ` : ''}
            {date}
          </p>
        </div>

        <p
          className={`${riseClass} mt-3 max-w-[17rem] font-serif text-[0.92rem] font-light italic leading-snug opacity-90`}
          style={long && !open ? { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', ...rise(0.15) } : rise(0.15)}
        >
          {verse}
        </p>
        {long && (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={EXPAND[lang]} className="flex h-6 w-9 items-center text-current opacity-70">
            <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}

        <div className="mt-auto pt-3">
          <LauncherMenuList enabledPages={enabledPages} instant={instant} mode="intro" size="sm" startDelay={0.25} />
        </div>
      </div>
    </div>
  );
}
