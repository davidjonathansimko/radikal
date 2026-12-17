'use client';

// Launcher 03: sub rubrici, o lista scurta si eleganta cu ultimele bloguri (primul mare, restul pe randuri).
// Fiecare element apare lin cand ajunge in ecran.

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRowTitles } from '@/hooks/useRowTitles';
import { getSupabaseClient } from '@/lib/supabase';
import { ReadTick } from '@/components/ReadMark';
import ReadTime from '@/components/ReadTime';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import { useUiSettings } from '@/lib/uiSettings';

interface Row {
  id: string;
  slug: string;
  title: string;
  image_url?: string | null;
  created_at: string;
  [key: string]: unknown;
}

const COUNT = 5;
const COLUMNS = 'id, slug, title, title_de, title_en, title_ro, title_ru, image_url, created_at';
const FALLBACK = 'id, slug, title, image_url, created_at';
const LOCALES: Record<string, string> = { de: 'de-DE', en: 'en-GB', ro: 'ro-RO', ru: 'ru-RU' };
const TEXT: Record<string, { latest: string; all: string }> = {
  de: { latest: 'Letzte Blogs', all: 'Alle Blogs' },
  en: { latest: 'Latest blogs', all: 'All blogs' },
  ro: { latest: 'Ultimele bloguri', all: 'Toate blogurile' },
  ru: { latest: 'Последние блоги', all: 'Все блоги' },
};

/** Apare lin cand intra in ecran (sau imediat, fara animatie). */
function Reveal({ instant, delay = 0, className = '', children }: { instant: boolean; delay?: number; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(instant);
  useEffect(() => {
    if (instant) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [instant]);
  return (
    <div ref={ref} className={`launcher-reveal ${shown ? 'in' : ''} ${className}`} style={{ transitionDelay: shown ? `${delay}ms` : undefined }}>
      {children}
    </div>
  );
}

export default function LauncherLatest({ lang, instant, featuredId = '' }: { lang: string; instant: boolean; featuredId?: string }) {
  const ui = useUiSettings();
  return (
    <>
      {ui.latestBlogs && <LatestBlogs lang={lang} instant={instant} featuredId={featuredId} />}
      {ui.latestTests && <LatestTestimonies lang={lang} instant={instant} />}
      {ui.latestReels && <LatestReels lang={lang} instant={instant} />}
    </>
  );
}

function LatestBlogs({ lang, instant, featuredId = '' }: { lang: string; instant: boolean; featuredId?: string }) {
  const t = TEXT[lang] ?? TEXT.de;
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = getSupabaseClient();
      const run = (cols: string) => sb.from('blog_posts').select(cols).eq('published', true).order('created_at', { ascending: false }).limit(COUNT + 1);
      const one = (cols: string) => sb.from('blog_posts').select(cols).eq('published', true).eq('id', featuredId).maybeSingle();
      let res = await run(COLUMNS);
      if (res.error) res = await run(FALLBACK);
      if (!alive || res.error) return;
      const latest = (res.data ?? []) as unknown as Row[];
      let featured: Row | null = null;
      if (featuredId) {
        let f = await one(COLUMNS);
        if (f.error) f = await one(FALLBACK);
        featured = (f.data as unknown as Row | null) ?? null;
      }
      if (!alive) return;
      // Blogul ales de tine e mereu primul (cel mare); dupa el, ultimele bloguri, fara el.
      const rest = latest.filter((r) => r.id !== featured?.id);
      setRows((featured ? [featured, ...rest] : rest).slice(0, COUNT));
    })();
    return () => {
      alive = false;
    };
  }, [featuredId]);

  const titleOf = useRowTitles(rows, lang);
  if (rows.length === 0) return null;

  const [first, ...rest] = rows;
  const date = (r: Row) => new Date(r.created_at).toLocaleDateString(LOCALES[lang] ?? 'de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  const title = (r: Row) => titleOf(r);

  return (
    <section className="mt-9" aria-label={t.latest} data-testid="launcher-latest">
      <Reveal instant={instant}>
        <h2 className="mb-4 flex items-center gap-3 font-cinzel text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-black/60 dark:text-white/60">
          <span>{t.latest}</span>
          <span className="h-px flex-1 bg-black/15 dark:bg-white/15" aria-hidden="true" />
        </h2>
      </Reveal>

      <Reveal instant={instant}>
        <Link href={`/blogs/${first.slug}`} className="group relative block h-48 overflow-hidden rounded-3xl bg-gradient-to-br from-black/20 to-black/5 dark:from-white/20 dark:to-white/5">
          {first.image_url && <Image src={first.image_url} alt="" fill sizes="(max-width: 448px) 90vw, 400px" className="object-cover transition-transform duration-500 group-active:scale-105" />}
          <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" aria-hidden="true" />
          <span className="force-white-text absolute inset-x-4 bottom-4">
            <span className="flex items-center gap-3 text-[0.7rem] tracking-[0.18em] text-white/70">
              <span>{date(first)}</span>
              <ReadTime table="blog_posts" id={first.id} lang={lang} color="text-white/70" className="tracking-normal" />
            </span>
            {title(first) ? (
              <span className="mt-1 line-clamp-2 block font-cinzel text-[1.15rem] font-semibold leading-snug text-white">{title(first)}</span>
            ) : (
              <span className="mt-2 block h-4 w-3/4 animate-pulse rounded bg-white/25" />
            )}
          </span>
        </Link>
      </Reveal>

      <ul className="mt-3 space-y-2">
        {rest.map((r, i) => (
          <li key={r.id}>
            <Reveal instant={instant} delay={i * 60}>
              <Link href={`/blogs/${r.slug}`} className="flex items-center gap-3 rounded-2xl border border-black/10 bg-black/[0.03] p-2.5 text-black transition-colors active:bg-black/[0.07] dark:border-white/10 dark:bg-white/[0.05] dark:text-white dark:active:bg-white/10">
                <span className="relative h-[58px] w-[58px] shrink-0 overflow-hidden rounded-xl bg-black/[0.07] dark:bg-white/10">
                  {r.image_url && <Image src={r.image_url} alt="" fill sizes="60px" className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  {title(r) ? <span className="line-clamp-2 block text-[0.98rem] font-light leading-snug tracking-wide">{title(r)}</span> : <span className="block h-4 w-3/4 animate-pulse rounded bg-black/10 dark:bg-white/10" />}
                  <span className="mt-0.5 flex items-center gap-3 text-xs text-black/45 dark:text-white/45">
                    <span className="text-black/45 dark:text-white/45">{date(r)}</span>
                    <ReadTime table="blog_posts" id={r.id} lang={lang} />
                  </span>
                </span>
                <ReadTick href={`/blogs/${r.slug}`} />
              </Link>
            </Reveal>
          </li>
        ))}
      </ul>

      <Reveal instant={instant} className="mt-5 flex justify-center">
        <Link href="/blogs" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/20 px-6 text-sm font-medium tracking-wide text-black transition-colors active:bg-black/[0.07] dark:border-white/25 dark:text-white dark:active:bg-white/10">
          {t.all}
          <span aria-hidden="true">›</span>
        </Link>
      </Reveal>
    </section>
  );
}

const LIST_COUNT = 6;
const LIST_TEXT: Record<string, { tests: string; allTests: string; reels: string; allReels: string }> = {
  de: { tests: 'Letzte Zeugnisse', allTests: 'Alle Zeugnisse', reels: 'Letzte Reels', allReels: 'Alle Reels' },
  en: { tests: 'Latest testimonies', allTests: 'All testimonies', reels: 'Latest reels', allReels: 'All reels' },
  ro: { tests: 'Ultimele mărturii', allTests: 'Toate mărturiile', reels: 'Ultimele reels', allReels: 'Toate reels' },
  ru: { tests: 'Последние свидетельства', allTests: 'Все свидетельства', reels: 'Последние reels', allReels: 'Все reels' },
};

interface ListRow {
  id: string;
  title: string;
  href: string;
  image_url?: string | null;
  created_at: string;
  sub?: string;
  [key: string]: unknown;
}

/** O lista scurta de randuri (ca la „Letzte Blogs"), cu titlu de sectiune si buton spre lista completa. */
function ListSection({ heading, rows, lang, instant, table, allHref, allLabel, testId }: { heading: string; rows: ListRow[]; lang: string; instant: boolean; table?: 'blog_posts' | 'testimonies'; allHref: string; allLabel: string; testId: string }) {
  const titleOf = useRowTitles(rows, lang);
  if (rows.length === 0) return null;
  return (
    <section className="mt-9" aria-label={heading} data-testid={testId}>
      <Reveal instant={instant}>
        <h2 className="mb-4 flex items-center gap-3 font-cinzel text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-black/60 dark:text-white/60">
          <span>{heading}</span>
          <span className="h-px flex-1 bg-black/15 dark:bg-white/15" aria-hidden="true" />
        </h2>
      </Reveal>
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const title = titleOf(r);
          return (
            <li key={r.id}>
              <Reveal instant={instant} delay={i * 60}>
                <Link href={r.href} className="flex items-center gap-3 rounded-2xl border border-black/10 bg-black/[0.03] p-2.5 text-black transition-colors active:bg-black/[0.07] dark:border-white/10 dark:bg-white/[0.05] dark:text-white dark:active:bg-white/10">
                  <span className="relative flex h-[58px] w-[58px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/[0.07] dark:bg-white/10">
                    {r.image_url ? <Image src={r.image_url} alt="" fill sizes="60px" className="object-cover" /> : <LauncherIcon id={table === 'testimonies' ? '/marturii' : '/reels'} className="h-6 w-6 text-black/45 dark:text-white/45" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    {title ? <span className="line-clamp-2 block text-[0.98rem] font-light leading-snug tracking-wide">{title}</span> : <span className="block h-4 w-3/4 animate-pulse rounded bg-black/10 dark:bg-white/10" />}
                    <span className="mt-0.5 flex items-center gap-3 text-xs text-black/45 dark:text-white/45">
                      <span className="text-black/45 dark:text-white/45">{new Date(r.created_at).toLocaleDateString(LOCALES[lang] ?? 'de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      {table ? <ReadTime table={table} id={r.id} lang={lang} /> : r.sub ? <span className="truncate text-black/45 dark:text-white/45">{r.sub}</span> : null}
                    </span>
                  </span>
                  {table && <ReadTick href={r.href} />}
                </Link>
              </Reveal>
            </li>
          );
        })}
      </ul>
      <Reveal instant={instant} className="mt-5 flex justify-center">
        <Link href={allHref} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/20 px-6 text-sm font-medium tracking-wide text-black transition-colors active:bg-black/[0.07] dark:border-white/25 dark:text-white dark:active:bg-white/10">
          {allLabel}
          <span aria-hidden="true">›</span>
        </Link>
      </Reveal>
    </section>
  );
}

/** Ultimele 6 marturii (sau cate sunt). */
function LatestTestimonies({ lang, instant }: { lang: string; instant: boolean }) {
  const t = LIST_TEXT[lang] ?? LIST_TEXT.de;
  const [rows, setRows] = useState<ListRow[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = getSupabaseClient();
      const run = (cols: string) => sb.from('testimonies').select(cols).eq('published', true).order('created_at', { ascending: false }).limit(LIST_COUNT);
      let res = await run(COLUMNS);
      if (res.error) res = await run(FALLBACK);
      if (!alive || res.error) return;
      const data = (res.data ?? []) as unknown as Row[];
      setRows(data.map((r) => ({ ...r, href: `/marturii/m/${r.slug}` })));
    })();
    return () => {
      alive = false;
    };
  }, []);

  return <ListSection heading={t.tests} rows={rows} lang={lang} instant={instant} table="testimonies" allHref="/marturii" allLabel={t.allTests} testId="launcher-latest-tests" />;
}

/** Ultimele 6 reels (sau cate sunt): textul lor, in limba cititorului. */
function LatestReels({ lang, instant }: { lang: string; instant: boolean }) {
  const t = LIST_TEXT[lang] ?? LIST_TEXT.de;
  const [rows, setRows] = useState<ListRow[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await getSupabaseClient().from('reels').select('*').eq('published', true).order('created_at', { ascending: false }).limit(LIST_COUNT);
      if (!alive || res.error) return;
      const data = (res.data ?? []) as unknown as Record<string, unknown>[];
      const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
      setRows(
        data.map((r) => ({
          id: String(r.id),
          // „title" e textul original; content_xx, daca exista, e titlul pe limba lui.
          title: str(r.content),
          title_de: str(r.content_de),
          title_en: str(r.content_en),
          title_ro: str(r.content_ro),
          title_ru: str(r.content_ru),
          href: '/reels',
          image_url: str(r.background_image_url) || null,
          created_at: String(r.created_at),
          sub: str(r.reference),
        })),
      );
    })();
    return () => {
      alive = false;
    };
  }, []);

  return <ListSection heading={t.reels} rows={rows} lang={lang} instant={instant} allHref="/reels" allLabel={t.allReels} testId="launcher-latest-reels" />;
}
