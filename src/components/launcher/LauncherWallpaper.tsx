'use client';

// Launcher 06: imagine la alegere, care se misca foarte lent; „Vers des Tages", capitolul si versetul („1,2") mare si subtire,
// luminos, ca un ceas de launcher, cartonas de sticla pentru verset si rubricile pe o singura coloana.
// Nu se deruleaza daca totul incape.

import React, { useState } from 'react';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { VERSE_LABEL, launcherImage, splitReference } from '@/lib/launcherBg';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

export default function LauncherWallpaper({ verse, reference, enabledPages, instant, bgs, customs }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const mode = theme === 'light' ? 'light' : 'dark';
  const { src, tone, optimized } = launcherImage('wallpaper', mode, bgs[`wallpaper-${mode}`], customs[`wallpaper-${mode}`]);
  const [open, setOpen] = useState(false);

  const { book, nums } = splitReference(reference);
  const big = nums || book;
  const bigSize = big.length <= 4 ? 'text-[6.2rem]' : big.length <= 6 ? 'text-[5rem]' : big.length <= 9 ? 'text-[3.6rem]' : 'text-[2.4rem]';
  const n = verse.length;
  const long = n > 150;
  const verseSize = n > 260 ? 'text-[0.98rem]' : n > 150 ? 'text-[1.06rem]' : 'text-[1.16rem]';
  const dark = tone === 'dark';
  const toneClass = dark ? 'force-white-text text-white' : 'text-black';
  const glow = dark ? '0 2px 30px rgba(255,255,255,0.28), 0 1px 3px rgba(0,0,0,0.25)' : '0 2px 30px rgba(255,255,255,0.7)';
  const shadow = dark ? '0 1px 14px rgba(0,0,0,0.5)' : '0 1px 14px rgba(255,255,255,0.6)';
  const card = dark ? 'border-white/25 bg-white/[0.1]' : 'border-black/10 bg-white/40';
  const riseClass = instant ? '' : 'launcher-rise';
  const rise = (d: number) => (instant ? undefined : { animationDelay: `${d}s` });

  return (
    <div id="launcher-home" className="relative -mt-12 -mb-24 overflow-hidden" style={{ height: '100svh' }}>
      <div className="launcher-kenburns absolute inset-0" aria-hidden="true">
        <Image src={src} alt="" fill priority quality={90} sizes="100vw" unoptimized={!optimized} className="object-cover" style={{ objectPosition: '50% 35%' }} />
      </div>
      <div aria-hidden="true" className={`absolute inset-0 ${dark ? 'bg-gradient-to-b from-black/25 via-black/25 to-black/55' : 'bg-gradient-to-b from-white/10 via-white/20 to-white/45'}`} />

      <div
        className={`scrollbar-hide relative z-10 mx-auto flex h-full w-full max-w-md flex-col overflow-y-auto overscroll-contain px-7 pt-[calc(env(safe-area-inset-top,0px)+16px)] ${toneClass}`}
        style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 10px)', scrollbarWidth: 'none' }}
      >
        <div className={riseClass} style={rise(0.05)}>
          <p className="flex items-center gap-3 font-cinzel text-[0.64rem] font-semibold uppercase tracking-[0.34em] opacity-90">
            <span className="h-px w-6 bg-current opacity-60" aria-hidden="true" />
            <span>{VERSE_LABEL[lang]}</span>
          </p>
          <p className={`mt-2 font-verse ${bigSize} lining-nums font-light leading-[0.9] tracking-tight`} style={{ textShadow: glow }}>
            {big}
          </p>
          {nums && (
            <p className="mt-3 flex items-center gap-3 font-cinzel text-[0.86rem] font-semibold uppercase tracking-[0.38em] opacity-90">
              <span>{book}</span>
              <span className="h-px w-10 bg-current opacity-50" aria-hidden="true" />
            </p>
          )}
        </div>

        <div className={`${riseClass} mt-4 rounded-3xl border px-5 py-4 backdrop-blur-md ${card}`} style={rise(0.18)}>
          <p
            className={`font-verse ${verseSize} font-medium italic leading-[1.5] tracking-[0.01em]`}
            style={{ textShadow: shadow, ...(long && !open ? { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {}) }}
          >
            {verse}
          </p>
          {long && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={EXPAND[lang]} className="mx-auto mt-1 flex h-6 w-10 items-center justify-center text-current opacity-70">
              <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
        </div>

        <div className="mt-auto pt-3">
          <LauncherMenuList enabledPages={enabledPages} instant={instant} mode="intro" size="sm" startDelay={0.3} />
        </div>
      </div>
    </div>
  );
}
