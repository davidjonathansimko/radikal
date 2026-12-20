'use client';

// Launcher 07 — „Swiss Typography / Editorial": fara imagine, fundal mat (carbune / hartie crem), linii foarte subtiri,
// rubrici in text foarte mare, fara pictograme, cu numarul de articole la exponent. Sagetica din dreapta (sau mouse-ul
// deasupra) arata o previzualizare a celui mai nou articol din rubrica.

import ContinueCard from '@/components/ContinueCard';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRowTitles } from '@/hooks/useRowTitles';
import { excerptOf, useHomeFeed, type FeedRow } from '@/hooks/useHomeFeed';
import { LOCALES, VERSE_LABEL } from '@/lib/launcherBg';
import { MORE_LABEL, NEW_LABEL, useHomeMenu } from '@/components/launcher/useHomeMenu';
import ReadTime from '@/components/ReadTime';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const LATEST: Record<string, string> = { de: 'Neuestes', en: 'Latest', ro: 'Cel mai nou', ru: 'Новое' };
const PEEK: Record<string, string> = { de: 'Vorschau', en: 'Preview', ro: 'Previzualizare', ru: 'Предпросмотр' };

export default function LauncherSwiss({ verse, reference, enabledPages, instant }: LauncherHomeProps) {
  const { lang, items } = useHomeMenu(enabledPages);
  const feed = useHomeFeed();
  const newestBlog = useMemo(() => feed.blogs.slice(0, 1), [feed.blogs]);
  const newestTest = useMemo(() => feed.tests.slice(0, 1), [feed.tests]);
  const blogTitle = useRowTitles(newestBlog, lang);
  const testTitle = useRowTitles(newestTest, lang);
  const [peek, setPeek] = useState<string | null>(null);

  const riseClass = instant ? '' : 'launcher-rise';
  const delay = (i: number) => (instant ? undefined : { animationDelay: `${0.08 + i * 0.05}s` });
  const n = verse.length;
  const verseSize = n > 220 ? 'text-[1.02rem]' : n > 140 ? 'text-[1.16rem]' : 'text-[1.34rem]';
  const line = 'border-black/[0.14] dark:border-white/[0.12]';
  const pad = (v: number | null) => (v === null ? '' : String(v).padStart(2, '0'));

  const countOf = (href: string) => (href === '/blogs' ? feed.blogCount : href === '/marturii' ? feed.testCount : null);
  const rowOf = (href: string): FeedRow | undefined => (href === '/blogs' ? feed.blogs[0] : href === '/marturii' ? feed.tests[0] : undefined);
  const titleOf = (href: string, row: FeedRow) => (href === '/blogs' ? blogTitle(row) : testTitle(row)) || '';
  const pathOf = (href: string, row: FeedRow) => (href === '/blogs' ? `/blogs/${row.slug}` : `/marturii/m/${row.slug}`);
  const tableOf = (href: string) => (href === '/blogs' ? 'blog_posts' : 'testimonies');

  return (
    <div
      id="launcher-home"
      className="relative -mt-12 -mb-24 min-h-[100svh] bg-[#F4F1EA] text-[#14120f] dark:bg-[#111111] dark:text-[#f1eee7]"
      style={{ paddingBottom: 'calc(var(--bar-space, 84px) + var(--mini-space, 0px) + 28px)' }}
    >
      <div className="mx-auto w-full max-w-md px-6 pt-[calc(env(safe-area-inset-top,0px)+18px)]">
        <header className={`${riseClass} border-b pb-5 ${line}`} style={delay(0)}>
          <div className="flex items-baseline justify-between gap-4 font-cinzel text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-[#14120f]/60 dark:text-[#f1eee7]/60">
            <span className="text-[#14120f]/60 dark:text-[#f1eee7]/60">{VERSE_LABEL[lang]}</span>
            <span className="text-[#14120f]/60 dark:text-[#f1eee7]/60">{reference}</span>
          </div>
          <p className={`mt-4 font-verse ${verseSize} font-medium italic leading-[1.38] tracking-[0.005em]`} style={n > 300 ? { display: '-webkit-box', WebkitLineClamp: 8, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}>
            {verse}
          </p>
        </header>

        <nav aria-label="Menu">
          <ContinueCard className="mb-1" />
          <ul>
            {items.map((item, i) => {
              const count = countOf(item.href);
              const row = rowOf(item.href);
              const open = peek === item.href && Boolean(row);
              return (
                <li key={item.href} className={`${riseClass} border-b ${line}`} style={delay(i + 1)} onPointerEnter={(e) => e.pointerType === 'mouse' && row && setPeek(item.href)} onPointerLeave={(e) => e.pointerType === 'mouse' && setPeek(null)}>
                  <div className="flex items-center">
                    <Link href={item.href} className="group flex min-h-[64px] flex-1 items-baseline gap-1 py-2.5 transition-opacity active:opacity-60">
                      <span className="font-verse text-[2.55rem] font-light leading-[1.05] tracking-tight">{item.label}</span>
                      {count !== null && count !== undefined && (
                        <sup className="font-cinzel text-[0.7rem] font-semibold tracking-widest text-[#14120f]/55 dark:text-[#f1eee7]/55">{pad(count)}</sup>
                      )}
                      {item.important && (
                        <sup className="text-sm font-semibold text-red-500" aria-label={NEW_LABEL[lang]}>
                          !
                        </sup>
                      )}
                    </Link>
                    {row && (
                      <button
                        type="button"
                        aria-label={PEEK[lang]}
                        aria-expanded={open}
                        onClick={() => setPeek(open ? null : item.href)}
                        className="flex h-10 w-10 items-center justify-center text-[#14120f]/55 dark:text-[#f1eee7]/55"
                      >
                        <svg className={`h-4 w-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {row && (
                    <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? '1fr' : '0fr' }}>
                      <div className="overflow-hidden">
                        <Link href={pathOf(item.href, row)} className="mb-4 block border-l border-[#14120f]/30 pl-4 transition-opacity active:opacity-60 dark:border-[#f1eee7]/30">
                          <span className="block font-cinzel text-[0.6rem] font-semibold uppercase tracking-[0.28em] text-[#14120f]/55 dark:text-[#f1eee7]/55">{LATEST[lang]}</span>
                          <span className="mt-1 block font-verse text-[1.3rem] font-medium leading-snug">{titleOf(item.href, row)}</span>
                          {excerptOf(row, lang) && <span className="mt-1 line-clamp-2 block text-[0.92rem] leading-snug text-[#14120f]/65 dark:text-[#f1eee7]/65">{excerptOf(row, lang)}</span>}
                          <span className="mt-1.5 flex items-center gap-3 text-xs text-[#14120f]/55 dark:text-[#f1eee7]/55">
                            <span className="text-[#14120f]/55 dark:text-[#f1eee7]/55">{new Date(row.created_at).toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            <ReadTime table={tableOf(item.href)} id={row.id} lang={lang} color="text-[#14120f]/55 dark:text-[#f1eee7]/55" />
                          </span>
                        </Link>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
            <li className={`${riseClass} border-b ${line}`} style={delay(items.length + 1)}>
              <button type="button" onClick={() => window.dispatchEvent(new Event('radikal-open-menu'))} className="flex min-h-[52px] w-full items-center justify-between py-2 text-left transition-opacity active:opacity-60">
                <span className="font-cinzel text-[0.8rem] font-semibold uppercase tracking-[0.3em] text-[#14120f]/70 dark:text-[#f1eee7]/70">{MORE_LABEL[lang]}</span>
                <span className="font-verse text-2xl text-[#14120f]/55 dark:text-[#f1eee7]/55" aria-hidden="true">
                  →
                </span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
