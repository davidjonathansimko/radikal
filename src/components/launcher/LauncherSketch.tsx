'use client';

// Launcher 09 — „Schita in creion": negru si alb (dupa tema), cu nuante de gri, ca o pagina de matematica scrisa de mana:
// patratele, scris de mana (Caveat), linii si chenare tremurate, desenate la intrare ca de un creion.

import React, { useState } from 'react';
import Link from 'next/link';
import { VERSE_LABEL } from '@/lib/launcherBg';
import { MORE_LABEL, NEW_LABEL, useHomeMenu } from '@/components/launcher/useHomeMenu';
import ContinueCard from '@/components/ContinueCard';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

const ink = 'text-neutral-800 dark:text-neutral-200';
const graphite = { textShadow: '0 0 1px rgba(120,120,120,0.45)' } as const;
const WOBBLE = { filter: 'url(#sketch-wobble)' } as const;

/** Linie trasata de mana, care se „deseneaza" la intrare. */
function PencilLine({ className = '', delay = 0, instant }: { className?: string; delay?: number; instant: boolean }) {
  return <div aria-hidden="true" className={`sketch-line w-full ${instant ? '' : 'sketch-draw'} ${className}`} style={{ ...WOBBLE, ...(instant ? {} : { animationDelay: `${delay}s` }) }} />;
}

export default function LauncherSketch({ verse, reference, enabledPages, instant }: LauncherHomeProps) {
  const { lang, items } = useHomeMenu(enabledPages);
  const [open, setOpen] = useState(false);
  const n = verse.length;
  const long = n > 170;
  const verseSize = n > 260 ? 'text-[1.4rem]' : n > 170 ? 'text-[1.6rem]' : 'text-[1.85rem]';
  const riseClass = instant ? '' : 'launcher-rise';
  const delay = (i: number) => (instant ? undefined : { animationDelay: `${0.1 + i * 0.07}s` });

  return (
    <div
      id="launcher-home"
      className={`sketch-paper relative -mt-12 -mb-24 min-h-[100svh] font-hand ${ink}`}
      style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 24px)' }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <filter id="sketch-wobble" x="-5%" y="-20%" width="110%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>
      {/* Linia de margine, ca in caiet (gri, nu rosie). */}
      <span aria-hidden="true" className="absolute inset-y-0 left-[22px] w-px bg-neutral-500/30 dark:bg-neutral-400/25" />
      <span aria-hidden="true" className="absolute inset-y-0 left-[26px] w-px bg-neutral-500/15 dark:bg-neutral-400/12" />

      <div className="relative mx-auto w-full max-w-md pl-12 pr-7 pt-[calc(env(safe-area-inset-top,0px)+30px)]">
        <header className={riseClass} style={delay(0)}>
          <p className="flex items-center gap-2 text-[1.35rem] font-semibold text-neutral-700 dark:text-neutral-300" style={graphite}>
            <span className="text-neutral-700 dark:text-neutral-300">{VERSE_LABEL[lang]}</span>
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={WOBBLE}>
              <path d="M12 3.5 14 9l5.5.4-4.2 3.6 1.4 5.4L12 15.3 7.3 18.4l1.4-5.4L4.5 9.4 10 9z" />
            </svg>
          </p>
          <PencilLine instant={instant} delay={0.2} className="mt-0.5" />
        </header>

        <section className={`${riseClass} relative mt-4 px-5 py-4`} style={delay(1)}>
          <div aria-hidden="true" className={`sketch-box pointer-events-none absolute inset-0 ${instant ? '' : 'sketch-draw'}`} style={{ ...WOBBLE, ...(instant ? {} : { animationDelay: '0.35s' }) }} />
          <p
            className={`relative ${verseSize} leading-[1.18] text-neutral-900 dark:text-neutral-100`}
            style={{ ...graphite, ...(long && !open ? { display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {}) }}
          >
            {verse}
          </p>
          {long && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={EXPAND[lang]} className="relative flex h-6 w-9 items-center text-neutral-600 dark:text-neutral-400">
              <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
          <p className="relative mt-2 text-right text-[1.3rem] font-semibold text-neutral-700 dark:text-neutral-300" style={graphite}>
            <span className="text-neutral-700 dark:text-neutral-300">— {reference}</span>
          </p>
        </section>

        <nav className="mt-3" aria-label="Menu">
          <ContinueCard className="mb-1" />
          <ul>
            {items.map((item, i) => (
              <li key={item.href} className={riseClass} style={delay(i + 2)}>
                <Link href={item.href} className="group flex min-h-[48px] items-center gap-4 py-1.5 transition-opacity active:opacity-60">
                  <LauncherIcon id={item.href} className="h-7 w-7 shrink-0 text-neutral-600 dark:text-neutral-400" />
                  <span className="text-[1.75rem] leading-none text-neutral-900 dark:text-neutral-100" style={graphite}>
                    {item.label}
                  </span>
                  {item.important && (
                    <span className="text-xl font-semibold text-red-500" aria-label={NEW_LABEL[lang]}>
                      (!)
                    </span>
                  )}
                </Link>
                <PencilLine instant={instant} delay={0.5 + i * 0.07} />
              </li>
            ))}
            <li className={riseClass} style={delay(items.length + 2)}>
              <button type="button" onClick={() => window.dispatchEvent(new Event('radikal-open-menu'))} className="flex min-h-[48px] w-full items-center gap-4 py-1.5 text-left opacity-70 transition-opacity active:opacity-50">
                <LauncherIcon id="more" className="h-7 w-7 shrink-0 text-neutral-600 dark:text-neutral-400" />
                <span className="text-[1.75rem] leading-none text-neutral-800 dark:text-neutral-200" style={graphite}>
                  {MORE_LABEL[lang]}
                </span>
                <svg className="ml-1 h-6 w-9 text-neutral-500" viewBox="0 0 36 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={WOBBLE}>
                  <path d="M3 13c8-4 17-5 28-1M25 6l7 6-7 6" />
                </svg>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
