'use client';

// Pagina principala in stil „launcher" (doar pe telefon, ales din admin): versetul sus, rubricile dedesubt.
// Fara bara de sus; bara de jos ramane. Ultimul rand („Mai mult") deschide meniul complet (juridic, notificari, cont).
//   launcher  = versetul mare
//   launcher2 = versetul compact: rubricile raman la vedere cu playerul mic deschis; fara derulare daca incap
//   launcher3 = ca launcher2, cu gradient gri pe fundal, iar dedesubt ultimele bloguri
//   launcher4, launcher4b = imagine pe tot ecranul (LauncherHero): A fara liste sub rubrici, B cu ultimele bloguri / marturii
//   launcher5..6 = stiluri cu imagine (vezi LauncherVertical, LauncherWallpaper)
//   launcher7..9 = stiluri fara imagine (Swiss Editorial, Cronologie, Schita in creion)

import React, { useState } from 'react';
import Link from 'next/link';
import type { AppLayout } from '@/lib/uiSettings';
import type { LauncherBgs, LauncherCustoms } from '@/lib/launcherBg';
import type { HeroVerseStyle } from '@/lib/heroVerseStyles';
import ContinueCard from '@/components/ContinueCard';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import LauncherLatest from '@/components/launcher/LauncherLatest';
import LauncherFog from '@/components/launcher/LauncherFog';
import LauncherHero from '@/components/launcher/LauncherHero';
import LauncherVertical from '@/components/launcher/LauncherVertical';
import LauncherWallpaper from '@/components/launcher/LauncherWallpaper';
import LauncherSwiss from '@/components/launcher/LauncherSwiss';
import LauncherTimeline from '@/components/launcher/LauncherTimeline';
import LauncherSketch from '@/components/launcher/LauncherSketch';
import { MORE_LABEL as MORE, NEW_LABEL, useHomeMenu } from '@/components/launcher/useHomeMenu';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };

export interface LauncherHomeProps {
  verse: string;
  reference: string;
  enabledPages: Set<string>;
  /** Fara animatie: tot ecranul apare dintr-o data. */
  instant: boolean;
  variant: Exclude<AppLayout, 'classic'>;
  /** Blogul mare din „Letzte Blogs" (Launcher 03); gol = cel mai nou. */
  featuredId: string;
  /** Imaginile de fundal alese (1-29 din public) pentru stilurile 04-06, pe tema; 0 = aleasa automat. */
  bgs: LauncherBgs;
  /** Imaginile proprii (din admin), care au prioritate fata de `bgs`. */
  customs: LauncherCustoms;
  /** Launcher 04: fontul versetului (vezi `heroVerseStyles`). */
  verseStyle?: HeroVerseStyle;
  /** Launcher 04 B: ultimele bloguri / marturii sub rubrici. */
  showLatest?: boolean;
}

export default function LauncherHome(props: LauncherHomeProps) {
  if (props.variant === 'launcher4') return <LauncherHero {...props} showLatest={false} />;
  if (props.variant === 'launcher4b') return <LauncherHero {...props} showLatest />;
  if (props.variant === 'launcher5') return <LauncherVertical {...props} />;
  if (props.variant === 'launcher6') return <LauncherWallpaper {...props} />;
  if (props.variant === 'launcher7') return <LauncherSwiss {...props} />;
  if (props.variant === 'launcher8') return <LauncherTimeline {...props} />;
  if (props.variant === 'launcher9') return <LauncherSketch {...props} />;
  return <LauncherPlain {...props} />;
}

function LauncherPlain({ verse, reference, enabledPages, instant, variant, featuredId }: LauncherHomeProps) {
  const { lang, items } = useHomeMenu(enabledPages);
  const [expanded, setExpanded] = useState(false);

  const compact = variant !== 'launcher';
  const graySoft = variant === 'launcher3';

  const n = verse.length;
  const size = compact
    ? n > 170 ? 'text-[0.88rem]' : n > 105 ? 'text-[0.97rem]' : 'text-[1.1rem]'
    : n > 170 ? 'text-[1.1rem]' : n > 100 ? 'text-[1.28rem]' : 'text-[1.6rem]';
  // Un verset foarte lung se prescurteaza (Launcher 02 si 03) si se desface la atingere.
  const clamped = compact && n > 200 && !expanded;

  const rise = (i: number) => (instant ? undefined : { animationDelay: `${0.32 + i * 0.05}s` });
  const riseClass = instant ? '' : 'launcher-rise';
  const row = compact ? 'min-h-[42px] gap-4 py-1' : 'min-h-[54px] gap-5 py-2.5';
  const label = compact ? 'text-[1.08rem]' : 'text-[1.2rem]';
  const icon = compact ? 'h-6 w-6' : 'h-[26px] w-[26px]';

  const content = (
    <>
      <section className={`${riseClass} text-center ${compact ? 'pb-3 pt-3' : 'pb-7 pt-10'}`} aria-label={reference} data-tour="home-verse">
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

      <nav aria-label="Menu" data-tour="home-menu">
        <ContinueCard className="mb-1" />
        <ul>
          {items.map((item, i) => (
            <li key={item.href} className={riseClass} style={rise(i)}>
              <Link href={item.href} className={`flex items-center rounded-2xl text-black transition-colors active:bg-black/[0.06] dark:text-white dark:active:bg-white/10 ${row}`}>
                <LauncherIcon id={item.href} className={icon} />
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
              <LauncherIcon id="more" className={icon} />
              <span className={`${label} font-light tracking-wide`}>{MORE[lang]}</span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );

  return (
    <div
      id="launcher-home"
      className="relative -mt-12 mx-auto flex w-full max-w-md flex-col px-7"
      style={{
        paddingTop: variant === 'launcher3' ? 'max(env(safe-area-inset-top, 0px), 40px)' : compact ? 'max(env(safe-area-inset-top, 0px), 10px)' : 'max(env(safe-area-inset-top, 0px), 24px)',
        // Cat timp playerul mic e deschis, pagina se poate derula pana sub el, ca ultimul rand („Mehr") sa nu ramana acoperit.
        paddingBottom: 'calc(var(--mini-space, 0px) + 12px)',
      }}
    >
      {/* Fum lin pe toata latimea, fara chenar si fara linii: se vede si pe tema luminoasa (gri deschis pe alb) si pe cea intunecata. */}
      {graySoft ? <LauncherFog height={600} light={0.17} dark={0.17} /> : <LauncherFog height={288} light={0.06} dark={0.08} />}
      {content}
      {graySoft && (
        <div data-tour="home-latest">
          <LauncherLatest lang={lang} instant={instant} featuredId={featuredId} />
        </div>
      )}
    </div>
  );
}
