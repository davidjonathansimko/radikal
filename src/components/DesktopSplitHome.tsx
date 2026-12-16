'use client';

// Desktop 02: pe prima pagina, spatiul de lectura (dreapta) arata „Letzte Blogs" si „Aktuelle Zeugnisse" ca lista editoriala curata:
// titlu mare cu serife, un rezumat de doua randuri, data si timpul de citire, fara poze aglomerate.

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useRowTitles } from '@/hooks/useRowTitles';
import { excerptOf, useHomeFeed, type FeedRow } from '@/hooks/useHomeFeed';
import { LOCALES } from '@/lib/launcherBg';
import ReadTime from '@/components/ReadTime';

const TEXT: Record<string, { blogs: string; tests: string; allBlogs: string; allTests: string }> = {
  de: { blogs: 'Letzte Blogs', tests: 'Aktuelle Zeugnisse', allBlogs: 'Alle Blogs', allTests: 'Alle Zeugnisse' },
  en: { blogs: 'Latest blogs', tests: 'Recent testimonies', allBlogs: 'All blogs', allTests: 'All testimonies' },
  ro: { blogs: 'Ultimele bloguri', tests: 'Mărturii recente', allBlogs: 'Toate blogurile', allTests: 'Toate mărturiile' },
  ru: { blogs: 'Последние блоги', tests: 'Свежие свидетельства', allBlogs: 'Все блоги', allTests: 'Все свидетельства' },
};
const COUNT = 6;

function Column({ heading, rows, path, table, all, allHref, lang }: { heading: string; rows: FeedRow[]; path: string; table: 'blog_posts' | 'testimonies'; all: string; allHref: string; lang: string }) {
  const list = useMemo(() => rows.slice(0, COUNT), [rows]);
  const titleOf = useRowTitles(list, lang);
  return (
    <section aria-label={heading}>
      <h2 className="mb-2 flex items-center gap-4 font-cinzel !text-[0.78rem] font-semibold uppercase !tracking-[0.3em] text-black/60 dark:text-white/60">
        <span>{heading}</span>
        <span className="h-px flex-1 bg-black/15 dark:bg-white/15" aria-hidden="true" />
      </h2>
      <ul>
        {list.map((r) => {
          const excerpt = excerptOf(r, lang);
          const title = titleOf(r);
          return (
            <li key={r.id} className="border-b border-black/10 dark:border-white/10">
              <Link href={`${path}/${r.slug}`} className="group block py-6 transition-opacity hover:opacity-80">
                {title ? (
                  <span className="block font-verse text-[2.1rem] font-medium leading-[1.15] tracking-tight text-black dark:text-white">{title}</span>
                ) : (
                  <span className="block h-8 w-2/3 animate-pulse rounded bg-black/10 dark:bg-white/10" />
                )}
                {excerpt && <span className="mt-2 line-clamp-2 block max-w-[46rem] text-[1.08rem] leading-relaxed text-black/65 dark:text-white/65">{excerpt}</span>}
                <span className="mt-3 flex items-center gap-4 text-sm text-black/50 dark:text-white/50">
                  <span className="text-black/50 dark:text-white/50">{new Date(r.created_at).toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  <ReadTime table={table} id={r.id} lang={lang} color="text-black/50 dark:text-white/50" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={allHref} className="mt-5 inline-flex items-center gap-2 text-sm font-medium tracking-wide text-black/70 transition-colors hover:text-black dark:text-white/70 dark:hover:text-white">
        <span className="text-black/70 dark:text-white/70">{all}</span>
        <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

export default function DesktopSplitHome() {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const t = TEXT[lang];
  const feed = useHomeFeed();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-16 px-12 py-12" data-testid="desktop-split-home">
      <Column heading={t.blogs} rows={feed.blogs} path="/blogs" table="blog_posts" all={t.allBlogs} allHref="/blogs" lang={lang} />
      <Column heading={t.tests} rows={feed.tests} path="/marturii/m" table="testimonies" all={t.allTests} allHref="/marturii" lang={lang} />
    </div>
  );
}
