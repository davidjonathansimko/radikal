'use client';

// Launcher 08 — „Cronologie verticala": o linie subtire pe stanga, cu puncte pentru Vers des Tages, Tagliche Andacht,
// Neuestes Zeugnis si Letzter Blog; dedesubt, celelalte rubrici. Ca un jurnal spiritual de zi cu zi.

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRowTitles } from '@/hooks/useRowTitles';
import { useHomeFeed, type FeedRow } from '@/hooks/useHomeFeed';
import { LOCALES, VERSE_LABEL } from '@/lib/launcherBg';
import { MORE_LABEL, NEW_LABEL, useHomeMenu } from '@/components/launcher/useHomeMenu';
import ContinueCard from '@/components/ContinueCard';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import ReadTime from '@/components/ReadTime';
import type { LauncherHomeProps } from '@/components/launcher/LauncherHome';

const EXPAND: Record<string, string> = { de: 'Ganzen Vers zeigen', en: 'Show the whole verse', ro: 'Arată tot versetul', ru: 'Показать весь стих' };
const TEST_LABEL: Record<string, string> = { de: 'Neuestes Zeugnis', en: 'Latest testimony', ro: 'Ultima mărturie', ru: 'Новое свидетельство' };
const BLOG_LABEL: Record<string, string> = { de: 'Letzter Blog', en: 'Latest blog', ro: 'Ultimul blog', ru: 'Последний блог' };
const OTHERS: Record<string, string> = { de: 'Weitere', en: 'More', ro: 'Mai multe', ru: 'Ещё' };

const muted = 'text-black/55 dark:text-white/55';

export default function LauncherTimeline({ verse, reference, enabledPages, instant }: LauncherHomeProps) {
  const { lang, items } = useHomeMenu(enabledPages);
  const feed = useHomeFeed();
  const newestBlog = useMemo(() => feed.blogs.slice(0, 1), [feed.blogs]);
  const newestTest = useMemo(() => feed.tests.slice(0, 1), [feed.tests]);
  const blogTitle = useRowTitles(newestBlog, lang);
  const testTitle = useRowTitles(newestTest, lang);
  const [open, setOpen] = useState(false);

  const riseClass = instant ? '' : 'launcher-rise';
  const delay = (i: number) => (instant ? undefined : { animationDelay: `${0.08 + i * 0.07}s` });
  const n = verse.length;
  const long = n > 170;
  const andacht = items.find((i) => i.href === '/andacht');
  const others = items.filter((i) => i.href !== '/andacht');
  const dateOf = (r: FeedRow) => new Date(r.created_at).toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'short', year: 'numeric' });

  const dot = (active = false) => (
    <span
      aria-hidden="true"
      className={`absolute top-[0.5rem] -left-[34px] block rounded-full bg-black dark:bg-white ${active ? 'launcher-pulse h-[11px] w-[11px]' : 'h-[9px] w-[9px] -translate-x-[-1px] opacity-80'}`}
    />
  );
  const tag = (text: string) => <span className={`block font-cinzel text-[0.62rem] font-semibold uppercase tracking-[0.3em] ${muted}`}>{text}</span>;

  const entry = (row: FeedRow | undefined, label: string, titleFn: (r: FeedRow) => string, path: string, table: 'blog_posts' | 'testimonies', i: number) => (
    <li className={`${riseClass} relative`} style={delay(i)}>
      {dot()}
      {tag(label)}
      {row ? (
        <Link href={`${path}/${row.slug}`} className="mt-1 block transition-opacity active:opacity-60">
          <span className="block font-verse text-[1.5rem] font-medium leading-snug">{titleFn(row) || '\u00a0'}</span>
          <span className={`mt-1 flex items-center gap-3 text-xs ${muted}`}>
            <span className={muted}>{dateOf(row)}</span>
            <ReadTime table={table} id={row.id} lang={lang} />
          </span>
        </Link>
      ) : (
        <span className="mt-2 block h-5 w-2/3 animate-pulse rounded bg-black/10 dark:bg-white/10" />
      )}
    </li>
  );

  return (
    <div id="launcher-home" className="relative -mt-12 mx-auto w-full max-w-md px-7 text-black dark:text-white" style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 40px)', paddingBottom: 'calc(var(--mini-space, 0px) + 16px)' }}>
      <ol className="relative ml-3 space-y-8 border-l border-black/20 pl-7 dark:border-white/20">
        <li className={`${riseClass} relative`} style={delay(0)}>
          {dot(true)}
          {tag(VERSE_LABEL[lang])}
          <p
            className="mt-2 font-verse text-[1.4rem] font-medium italic leading-[1.42]"
            style={long && !open ? { display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}
          >
            {verse}
          </p>
          {long && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={EXPAND[lang]} className={`flex h-6 w-9 items-center ${muted}`}>
              <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
          <p className={`mt-2 font-cinzel text-[0.74rem] font-semibold uppercase tracking-[0.24em] ${muted}`}>{reference}</p>
        </li>

        {andacht && (
          <li className={`${riseClass} relative`} style={delay(1)}>
            {dot()}
            <Link href="/andacht" className="flex items-center gap-4 transition-opacity active:opacity-60">
              <LauncherIcon id="/andacht" className="h-7 w-7 shrink-0" />
              <span className="font-verse text-[1.5rem] font-medium leading-tight">{andacht.label}</span>
            </Link>
          </li>
        )}

        {entry(feed.tests[0], TEST_LABEL[lang], testTitle, '/marturii/m', 'testimonies', 2)}
        {entry(feed.blogs[0], BLOG_LABEL[lang], blogTitle, '/blogs', 'blog_posts', 3)}
      </ol>

      <div className={`${riseClass} mt-10`} style={delay(4)}>
        <p className={`mb-1 flex items-center gap-3 font-cinzel text-[0.62rem] font-semibold uppercase tracking-[0.3em] ${muted}`}>
          <span className={muted}>{OTHERS[lang]}</span>
          <span className="h-px flex-1 bg-black/15 dark:bg-white/15" aria-hidden="true" />
        </p>
        <ContinueCard className="mb-2" />
        <ul>
          {others.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-[46px] items-center gap-4 rounded-2xl py-1 transition-opacity active:opacity-60">
                <LauncherIcon id={item.href} className="h-6 w-6 shrink-0" />
                <span className="text-[1.1rem] font-light tracking-wide">{item.label}</span>
                {item.important && (
                  <span className="text-base font-semibold text-red-500" aria-label={NEW_LABEL[lang]}>
                    (!)
                  </span>
                )}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => window.dispatchEvent(new Event('radikal-open-menu'))} className="flex min-h-[46px] w-full items-center gap-4 rounded-2xl py-1 text-left opacity-70 transition-opacity active:opacity-50">
              <LauncherIcon id="more" className="h-6 w-6 shrink-0" />
              <span className="text-[1.1rem] font-light tracking-wide">{MORE_LABEL[lang]}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
