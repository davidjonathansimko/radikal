'use client';

// Launcher 05: imagine pe tot ecranul, referinta mare scrisa pe verticala in dreapta, iar in stanga
// „Vers des Tages", versetul scris elegant si lista rubricilor. Nu se deruleaza daca totul incape.

import React, { useState } from 'react';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { VERSE_LABEL, launcherImage } from '@/lib/launcherBg';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

export default function LauncherVertical({ verse, reference, enabledPages, instant, bgs, customs }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const mode = theme === 'light' ? 'light' : 'dark';
  const { src, tone, optimized } = launcherImage('vertical', mode, bgs[`vertical-${mode}`], customs[`vertical-${mode}`]);
  const [open, setOpen] = useState(false);

  const title = reference.toUpperCase();
  const titleSize = title.length <= 15 ? 'text-[2.3rem]' : title.length <= 21 ? 'text-[1.75rem]' : 'text-[1.35rem]';
  const n = verse.length;
  const long = n > 150;
  const verseSize = n > 260 ? 'text-[0.98rem]' : n > 150 ? 'text-[1.08rem]' : 'text-[1.22rem]';
  const dark = tone === 'dark';
  const toneClass = dark ? 'force-white-text text-white' : 'text-black';
  const shadow = dark ? '0 1px 18px rgba(0,0,0,0.6), 0 0 2px rgba(0,0,0,0.4)' : '0 1px 18px rgba(255,255,255,0.75)';
  const riseClass = instant ? '' : 'launcher-rise';
  const delay = (d: number) => (instant ? undefined : { animationDelay: `${d}s` });

  return (
    // Inaltimea = ecranul intreg; marginile negative anuleaza spatiul rezervat de layout pentru bara de sus si cea de jos.
    <div id="launcher-home" className="relative -mt-12 -mb-24 overflow-hidden" style={{ height: '100svh' }}>
      <Image src={src} alt="" fill priority quality={90} sizes="100vw" unoptimized={!optimized} className="object-cover" style={{ objectPosition: '55% 50%' }} />
      <div aria-hidden="true" className={`absolute inset-0 ${dark ? 'bg-gradient-to-r from-black/65 via-black/30 to-black/15' : 'bg-gradient-to-r from-white/70 via-white/35 to-white/15'}`} />

      <div className={`relative z-10 mx-auto flex h-full w-full max-w-md ${toneClass}`}>
        <div
          className="scrollbar-hide flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain pl-7 pr-2 pt-[calc(env(safe-area-inset-top,0px)+16px)]"
          style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 10px)', scrollbarWidth: 'none' }}
        >
          <p className={`${riseClass} flex items-center gap-2.5 font-cinzel text-[0.64rem] font-semibold uppercase tracking-[0.3em] opacity-90`} style={delay(0.05)}>
            <span>{VERSE_LABEL[lang]}</span>
            <span className="h-px w-8 bg-current opacity-60" aria-hidden="true" />
          </p>
          <div className={riseClass} style={delay(0.1)}>
            <span className="mt-2 block font-cinzel text-[2rem] leading-[0.55] opacity-40" aria-hidden="true">
              “
            </span>
            <p
              className={`max-w-[16.5rem] font-verse ${verseSize} font-medium italic leading-[1.45] tracking-[0.01em]`}
              style={{ textShadow: shadow, ...(long && !open ? { display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {}) }}
            >
              {verse}
            </p>
          </div>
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
        <div className={`${riseClass} shrink-0 self-start pb-6 pr-4 pt-[calc(env(safe-area-inset-top,0px)+16px)]`} style={{ maxHeight: '62%', ...delay(0.2) }}>
          <p
            className={`select-none font-cinzel ${titleSize} font-normal tracking-[0.2em]`}
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', maxHeight: '100%', textShadow: shadow }}
            aria-hidden="true"
          >
            {title}
          </p>
        </div>
      </div>
    </div>
  );
}
