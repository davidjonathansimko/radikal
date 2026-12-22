'use client';

// Launcher 04: prima pagina e o imagine mare, cu „Vers des Tages", referinta mare si versetul scris elegant pe ea,
// iar jos „Mehr entdecken". Imaginea se topeste lin in pagina (ca ceata), iar la derulare titlul („JUDAS 1,2") se
// micsoreaza si se roteste pe marginea dreapta. Rubricile curg lin, una dupa alta.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { arrivedByBack } from '@/lib/navHistory';
import { VERSE_LABEL, launcherImage, smokeMask, splitReference } from '@/lib/launcherBg';
import { heroVerseStyle } from '@/lib/heroVerseStyles';
import LauncherMenuList from '@/components/launcher/LauncherMenuList';
import LauncherLatest from '@/components/launcher/LauncherLatest';
import LauncherPhoto from '@/components/launcher/LauncherPhoto';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const MORE: Record<string, string> = { de: 'Mehr entdecken', en: 'Discover more', ro: 'Descoperă mai mult', ru: 'Узнать больше' };

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** Cat de mic ajunge titlul pe marginea dreapta, si cat de sus. */
const END_SCALE = 0.4;
const END_TOP = 24;
const END_RIGHT = 14;

export default function LauncherHero({ verse, reference, enabledPages, instant, bgs, customs, featuredId, verseStyle, showLatest = false }: LauncherHomeProps) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const mode = theme === 'light' ? 'light' : 'dark';
  const img = launcherImage('hero', mode, bgs[`hero-${mode}`], customs[`hero-${mode}`]);
  const tone = img.tone;
  const menuRef = useRef<HTMLElement>(null);
  const holdRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [late, setLate] = useState(false);

  const { book, nums } = splitReference(reference);
  const bookSize = book.length <= 8 ? 'text-[2.7rem]' : book.length <= 11 ? 'text-[2.15rem]' : book.length <= 16 ? 'text-[1.8rem]' : 'text-[1.45rem]';
  const n = verse.length;
  const vs = heroVerseStyle(verseStyle);
  const baseRem = n > 260 ? 1.02 : n > 170 ? 1.14 : n > 100 ? 1.28 : 1.42;
  const rise = (d: number) => (instant ? undefined : { animationDelay: `${d}s` });
  const riseClass = instant ? '' : 'launcher-rise';
  const dark = tone === 'dark';
  const shadow = dark ? '0 1px 22px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.35)' : '0 1px 22px rgba(255,255,255,0.7)';
  const heroInk = dark ? 'force-white-text text-white' : 'text-black';

  useEffect(() => setMounted(true), []);

  const HOME_Y_KEY = 'radikalHeroScroll';
  const rootRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const restoring = useRef(false);
  const byBack = useRef(false);

  // Intoarcerea cu „inapoi" te lasa exact unde ai ramas (de ex. la lista de rubrici); din logo sau dintr-un link pornesti sus.
  // Pana se aseaza pozitia, pagina ramane ascunsa o clipa, ca sa nu se vada titlul sarind.
  useIsoLayoutEffect(() => {
    let target = 0;
    byBack.current = arrivedByBack();
    try {
      const saved = JSON.parse(sessionStorage.getItem(HOME_Y_KEY) || 'null') as { y: number; at: number } | null;
      if (saved && byBack.current && Date.now() - saved.at < 30 * 60 * 1000) target = saved.y;
    } catch {
      /* nu conteaza */
    }
    // O pozitie „la mijlocul" animatiei a titlului (diagonal) nu e una pe care s-o pastram.
    if (target > 0 && target < window.innerHeight * 0.18) target = 0;
    const root = rootRef.current;
    // Browserul poate readuce singur o pozitie veche (si dupa montare); daca vrem sus (ex. din logo), o fortam si pe aceea.
    if (target <= 0 && !byBack.current) {
      try {
        sessionStorage.removeItem(HOME_Y_KEY);
      } catch {
        /* nu conteaza */
      }
      return;
    }
    if (target <= 0) {
      try {
        sessionStorage.removeItem(HOME_Y_KEY);
      } catch {
        /* nu conteaza */
      }
    }
    restoring.current = true;
    if (root && (target > 0 || window.scrollY > 4)) root.style.opacity = '0';
    let touched = false;
    const stop = () => (touched = true);
    const stopEvents = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const;
    stopEvents.forEach((ev) => window.addEventListener(ev, stop, { passive: true, once: true }));
    const place = () => {
      if (!touched && Math.abs(window.scrollY - target) > 2) window.scrollTo({ top: target, behavior: 'instant' });
    };
    place();
    const timers = [40, 120, 300, 600].map((ms) => window.setTimeout(place, ms));
    const reveal = window.setTimeout(() => {
      restoring.current = false;
      if (root) {
        root.style.transition = 'opacity 0.25s ease-out';
        root.style.opacity = '';
      }
      if (flyRef.current) flyRef.current.style.opacity = '';
    }, 140);
    const done = window.setTimeout(() => {
      restoring.current = false;
    }, 700);
    return () => {
      [...timers, reveal, done].forEach((id) => window.clearTimeout(id));
      stopEvents.forEach((ev) => window.removeEventListener(ev, stop));
      restoring.current = false;
      if (root) root.style.opacity = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pozitia se tine minte la derulare; „Mehr entdecken" dispare cand cobori si revine, la locul lui, cand urci.
  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const y = window.scrollY;
      const p = Math.min(1, Math.max(0, y / (window.innerHeight * 0.2)));
      const wrap = moreRef.current;
      if (wrap) {
        wrap.style.opacity = String(1 - p);
        wrap.style.transform = `translateY(${(p * 16).toFixed(1)}px)`;
        wrap.style.pointerEvents = p > 0.5 ? 'none' : '';
      }
      if (!restoring.current) {
        try {
          sessionStorage.setItem(HOME_Y_KEY, JSON.stringify({ y, at: Date.now() }));
        } catch {
          /* nu conteaza */
        }
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // O pozitie „la mijlocul” animatiei (titlul pe diagonala) se aseaza pe primul ecran, cand nu venim cu „inapoi”.
  useEffect(() => {
    if (byBack.current) return;
    const snap = () => {
      const y = window.scrollY;
      if (y > 4 && y < window.innerHeight * 0.45) window.scrollTo(0, 0);
    };
    const timers = [60, 350].map((ms) => window.setTimeout(snap, ms));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  // Titlul „zboara" de pe ecranul 1 pe marginea dreapta, pe masura ce derulezi: mai mic, rotit, mereu la vedere.
  useEffect(() => {
    const hold = holdRef.current;
    const fly = flyRef.current;
    if (!mounted || !hold || !fly) return;
    let geo = { x0: 0, y0: 0, w: 0, h: 0, vw: 0, range: 1 };
    let raf = 0;
    let lateNow = false;

    const measure = () => {
      const r = hold.getBoundingClientRect();
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      // Daca pagina e scurta, rotirea trebuie sa se termine inainte de capatul ei.
      const range = Math.max(120, Math.min(window.innerHeight * 0.5, maxScroll - 12));
      geo = { x0: r.left, y0: r.top + window.scrollY, w: fly.offsetWidth, h: fly.offsetHeight, vw: document.documentElement.clientWidth, range };
    };
    const apply = () => {
      raf = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / geo.range));
      const e = p * p * (3 - 2 * p);
      const s = 1 + (END_SCALE - 1) * e;
      const xEnd = geo.vw - END_RIGHT - geo.h * END_SCALE;
      const yEnd = END_TOP + geo.w * END_SCALE;
      const x = geo.x0 + (xEnd - geo.x0) * e;
      // 04 A: titlul ramane pe marginea dreapta, sus, pe tot parcursul derularii (ca la inceput).
      // 04 B: dupa ce a ajuns pe margine, ramane „lipit" de pagina si pleaca odata cu ea, ca sa nu treaca peste liste.
      const carried = Math.max(0, window.scrollY - geo.range);
      const y = showLatest ? (geo.y0 - window.scrollY) * (1 - e) + yEnd * e - carried : geo.y0 + (yEnd - geo.y0) * e;
      fly.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(-90 * e).toFixed(2)}deg) scale(${s.toFixed(3)})`;
      const isLate = e > 0.5;
      if (isLate !== lateNow) {
        lateNow = isLate;
        setLate(isLate);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onResize = () => {
      // Pe telefon bara browserului se ascunde / apare la derulare si schimba doar inaltimea: re-masurarea de atunci muta titlul inapoi
      // si inainte („tremur" milimetric). Contează doar schimbarea latimii (rotire, redimensionare).
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      measure();
      apply();
    };

    let lastW = window.innerWidth;
    measure();
    apply();
    if (restoring.current) fly.style.opacity = '0';
    fly.style.visibility = 'visible';
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    // Fonturile si animatia de intrare pot muta titlul dupa prima masurare.
    const t = window.setTimeout(() => {
      lastW = -1;
      onResize();
    }, 900);
    return () => {
      window.clearTimeout(t);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [mounted, book, nums, bookSize, showLatest]);

  const title = (
    <>
      <span className={`block break-words font-cinzel ${bookSize} font-semibold uppercase leading-[1.02] tracking-wide`}>{book}</span>
      {nums && <span className="-mt-0.5 block font-verse text-[2.6rem] font-light italic leading-none opacity-90 lining-nums">{nums}</span>}
    </>
  );

  const mask = smokeMask(0.4);

  return (
    <div id="launcher-home" ref={rootRef} className="relative -mt-12">
      <section className="relative flex min-h-[100svh] flex-col overflow-hidden">
        <div className="absolute inset-0" style={{ WebkitMaskImage: mask, maskImage: mask }} aria-hidden="true">
          <LauncherPhoto img={img} objectPosition="50% 40%" />
          <div className={`absolute inset-0 ${dark ? 'bg-black/35' : 'bg-white/25'}`} />
        </div>
        <div className="launcher-mist" aria-hidden="true" />

        <div className={`relative z-10 mx-auto w-full max-w-md px-7 pt-[16svh] ${heroInk}`}>
          <p className={`${riseClass} flex items-center gap-3 font-cinzel text-[0.7rem] font-semibold uppercase tracking-[0.36em] opacity-90`} style={rise(0.05)}>
            <span>{VERSE_LABEL[lang]}</span>
            <span className="h-px w-10 bg-current opacity-60" aria-hidden="true" />
          </p>
          {/* Locul titlului in pagina; titlul care se misca e desenat deasupra, in `fly`. */}
          <div ref={holdRef} className="mt-5 w-fit" style={{ visibility: mounted ? 'hidden' : undefined }} aria-label={reference}>
            {title}
          </div>
          <div className={`${riseClass} my-5 h-px w-14 bg-current opacity-50`} style={rise(0.3)} aria-hidden="true" />
          <div className={riseClass} style={rise(0.35)} data-tour="home-verse">
            <span className="block font-cinzel text-[2.6rem] leading-[0.6] opacity-40" aria-hidden="true">
              “
            </span>
            <p
              className="max-w-[21rem]"
              style={{ ...vs.css, fontSize: `${(baseRem * vs.scale).toFixed(3)}rem`, textShadow: shadow, ...(n > 330 ? { display: '-webkit-box', WebkitLineClamp: 9, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {}) }}
            >
              {verse}
            </p>
          </div>
        </div>

        {/* Butonul sta intr-un strat separat: animatia de intrare ar anula centrarea facuta cu `transform`.
            Cat timp e playerul mic pe ecran, butonul se ridica putin, ca sa nu se lipeasca de el. */}
        <div
          ref={moreRef}
          className="absolute inset-x-0 z-10 flex justify-center transition-[bottom] duration-500 ease-out"
          style={{ bottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 18px + clamp(0px, var(--mini-space, 0px), 1px) * 6)' }}
        >
          <button
            type="button"
            onClick={() => menuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className={`${riseClass} flex flex-col items-center gap-1 rounded-full px-5 py-1.5 text-black dark:text-white`}
            data-tour="home-more"
            style={rise(0.6)}
          >
            <svg className="launcher-nudge h-5 w-5 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
            <span className="text-[0.7rem] font-medium uppercase tracking-[0.26em]">{MORE[lang]}</span>
          </button>
        </div>
      </section>

      <section ref={menuRef} className="mx-auto w-full max-w-md scroll-mt-3 px-7 pt-4 text-black dark:text-white" style={{ paddingBottom: 'calc(var(--mini-space, 0px) + 20px)' }}>
        <div data-tour="home-menu">
          <LauncherMenuList enabledPages={enabledPages} instant={instant} mode="reveal" />
        </div>
        {/* Dedesubt, ca la Launcher 03: ultimele bloguri (primul mare), ultimele marturii, optional reels. Se poate opri din admin. */}
        {showLatest && (
          <div className="mt-14" data-tour="home-latest">
            <LauncherLatest lang={lang} instant={instant} featuredId={featuredId} />
          </div>
        )}
      </section>

      {mounted &&
        createPortal(
          <div
            ref={flyRef}
            data-testid="hero-title"
            aria-hidden="true"
            className={`pointer-events-none fixed left-0 top-0 z-[50] w-max origin-top-left select-none whitespace-nowrap transition-colors duration-500 ${late ? 'text-black dark:text-white' : heroInk}`}
            style={{ visibility: 'hidden', willChange: 'transform', textShadow: late ? 'none' : shadow, transition: 'color 0.5s, opacity 0.25s ease-out' }}
          >
            <div className={riseClass} style={rise(0.15)}>
              {title}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
