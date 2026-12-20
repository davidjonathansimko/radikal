'use client';

// Desktop 02 — „Split-Screen Editorial" (ales din admin, doar de la 1024 px): in stanga un panou fix cu versetul zilei si
// rubricile, care nu se reincarca la schimbarea paginii; in dreapta ramane spatiul de lectura (vezi stilurile din globals.css).
// Panoul preia aspectul stilului Launcher ales pentru telefon (imaginea la 04-06, fum gri la 03, hartie la 07, caiet la 09).
// In articole apare „Fokus-Modus", care strange panoul la o bara de 80 px, doar cu pictograme.

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { useNewsMenu } from '@/hooks/useNewsMenu';
import { useMobileLayout } from '@/hooks/useMobileLayout';
import { useHomeVerse } from '@/hooks/useHomeVerse';
import { fetchEnabledPages } from '@/lib/pageSettings';
import { buildMenuItems } from '@/lib/menuItems';
import { useUiSettings, type AppLayout } from '@/lib/uiSettings';
import { VERSE_LABEL, launcherImage, smokeMask, splitReference, type LauncherStyleKey } from '@/lib/launcherBg';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import LauncherFog from '@/components/launcher/LauncherFog';
import LauncherPhoto from '@/components/launcher/LauncherPhoto';

const FOCUS: Record<string, { on: string; off: string }> = {
  de: { on: 'Fokus-Modus', off: 'Panel zeigen' },
  en: { on: 'Focus mode', off: 'Show panel' },
  ro: { on: 'Mod focus', off: 'Arată panoul' },
  ru: { on: 'Режим фокуса', off: 'Показать панель' },
};
const HIDDEN_PREFIXES = ['/admin', '/auth', '/reels', '/offline'];
const IMAGE_STYLE: Partial<Record<AppLayout, LauncherStyleKey>> = { launcher4: 'hero', launcher4b: 'hero', launcher5: 'vertical', launcher6: 'wallpaper' };

export default function DesktopSplit() {
  const ui = useUiSettings();
  const mobile = useMobileLayout();
  const pathname = usePathname() || '/';
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const { theme } = useTheme();
  const mode = theme === 'light' ? 'light' : 'dark';
  const news = useNewsMenu();
  const verse = useHomeVerse();
  const [enabledPages, setEnabledPages] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const enabled = ui.desktopLayout === 'split' && !mobile && !HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const reading = pathname.split('/').filter(Boolean).length >= 2;
  const focused = focus && reading;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchEnabledPages().then((s) => alive && setEnabledPages(s));
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    const root = document.documentElement;
    if (enabled) root.setAttribute('data-desktop-split', focused ? 'focus' : 'on');
    else root.removeAttribute('data-desktop-split');
    return () => root.removeAttribute('data-desktop-split');
  }, [enabled, focused]);

  if (!enabled) return null;

  const variant = ui.appLayout;
  const imageStyle = IMAGE_STYLE[variant];
  const photo = imageStyle && ui.desktopImages ? launcherImage(imageStyle, mode, ui.launcherBgs[`${imageStyle}-${mode}`], ui.launcherCustom[`${imageStyle}-${mode}`]) : null;
  const dark = photo ? photo.tone === 'dark' : false;
  const swiss = variant === 'launcher7';
  const sketch = variant === 'launcher9';

  const items = buildMenuItems(lang, enabledPages, news.visible);
  const { book, nums } = splitReference(verse.reference);
  const long = verse.text.length > 230;

  const ink = photo
    ? dark
      ? 'force-white-text text-white'
      : 'text-black'
    : swiss
      ? 'bg-[#F4F1EA] text-[#14120f] dark:bg-[#111111] dark:text-[#f1eee7]'
      : sketch
        ? 'sketch-paper font-hand text-neutral-900 dark:text-neutral-100'
        : 'text-black dark:text-white';
  const verseFont = sketch ? 'text-[1.7rem] leading-[1.2]' : 'font-verse text-[1.35rem] font-medium italic leading-[1.5]';
  const itemFont = sketch ? 'text-[1.6rem] leading-none' : swiss ? 'font-verse text-[1.7rem] font-light tracking-tight' : 'text-[1.12rem] font-light tracking-wide';
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <aside
        className={`desktop-split-panel ${ink} ${focused ? 'is-focus' : ''}`}
        aria-label="Menu"
        data-testid="desktop-split-panel"
      >
        {photo && (
          <div className="absolute inset-0" aria-hidden="true" style={{ WebkitMaskImage: variant === 'launcher4' || variant === 'launcher4b' ? smokeMask(0.55) : undefined, maskImage: variant === 'launcher4' || variant === 'launcher4b' ? smokeMask(0.55) : undefined }}>
            <LauncherPhoto img={photo} quality={85} sizes="420px" objectPosition="50% 40%" />
            <div className={`absolute inset-0 ${dark ? 'bg-black/45' : 'bg-white/40'}`} />
          </div>
        )}
        {(variant === 'launcher3' || (imageStyle && !photo)) && <LauncherFog height={600} light={0.17} dark={0.17} />}

        <div className={`relative flex h-full flex-col ${focused ? 'items-center px-0 py-6' : 'px-10 py-8'}`}>
          <Link href="/" className="mb-8 block shrink-0" aria-label="RADIKAL.">
            <Image
              src={theme === 'dark' || (photo && dark) ? '/radikal.logo.weiß.hintergrund.png' : '/radikal.logo.schwarz.hintergrund.png'}
              alt="Radikal Logo"
              width={120}
              height={120}
              className="h-auto rounded-sm"
              style={{ width: focused ? 44 : 104, height: 'auto' }}
            />
          </Link>

          {!focused && (
            <section className="mb-8 shrink-0" aria-label={verse.reference}>
              <p className="flex items-center gap-3 font-cinzel text-[0.66rem] font-semibold uppercase tracking-[0.34em] opacity-80">
                <span>{VERSE_LABEL[lang]}</span>
                <span className="h-px w-10 bg-current opacity-50" aria-hidden="true" />
              </p>
              <h2 className={`mt-3 font-cinzel text-[2rem] font-semibold uppercase leading-[1.05] tracking-wide ${sketch ? '!font-hand !text-[2.4rem] !normal-case' : ''}`}>
                {book}
                {nums && <span className="ml-2 font-verse text-[1.9rem] font-light normal-case italic opacity-90 lining-nums">{nums}</span>}
              </h2>
              <p
                className={`mt-4 ${verseFont}`}
                style={long && !expanded ? { display: '-webkit-box', WebkitLineClamp: 7, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}
              >
                {verse.text}
              </p>
              {long && (
                <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="mt-1 flex h-6 w-9 items-center opacity-70">
                  <svg className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              )}
            </section>
          )}

          <nav aria-label="Menu" className={`${focused ? 'w-full' : ''} min-h-0 flex-1 overflow-y-auto scrollbar-hide`}>
            <ul className={focused ? 'flex flex-col items-center gap-1' : ''}>
              {items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={item.label}
                    aria-current={active(item.href) ? 'page' : undefined}
                    className={`desktop-split-link group relative flex items-center rounded-xl transition-[transform,opacity] duration-300 ease-out ${active(item.href) ? 'is-active' : 'opacity-85 hover:opacity-100'} ${focused ? 'h-11 w-11 justify-center' : 'min-h-[46px] gap-5 py-1.5 pl-4 pr-2'}`}
                  >
                    <span aria-hidden="true" className="desktop-split-bar absolute left-0 top-1/2 h-6 w-[2px] -translate-y-1/2 rounded-full" />
                    <LauncherIcon id={item.href} className="h-6 w-6 shrink-0" />
                    {!focused && (
                      <span className={itemFont}>
                        {item.label}
                        {item.important && <span className="ml-1.5 font-semibold text-red-500">(!)</span>}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </aside>

      {reading && (
        <button type="button" onClick={() => setFocus((v) => !v)} aria-pressed={focused} className="desktop-focus-btn" data-testid="desktop-focus-btn">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {focused ? <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
          </svg>
          <span>{focused ? FOCUS[lang].off : FOCUS[lang].on}</span>
        </button>
      )}
    </>
  );
}
