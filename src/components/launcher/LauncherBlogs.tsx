'use client';

// Lista in stil „launcher" (doar pe telefon, aleasa din admin), pentru Blogs si Zeugnisse: o banda de pastile
// (sortare + categorii), o lista curata si, in dreapta, alfabetul „val" cu care sari la litera dorita (ca la Niagara Launcher).
// La Zeugnisse exista in plus modul „Rubrici" (cuprinsul), dat de `renderTree`.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useLanguage } from '@/hooks/useLanguage';
import { useRowTitles } from '@/hooks/useRowTitles';
import { fetchCategories, categoryName, type Category } from '@/lib/categories';
import { alphabetFor, letterOf } from '@/lib/alphabet';
import { getSupabaseClient } from '@/lib/supabase';
import ArchiveButton from '@/components/ArchiveButton';
import SeriesButton from '@/components/SeriesButton';
import { ReadTick } from '@/components/ReadMark';
import ReadTime from '@/components/ReadTime';
import AlphabetWave from '@/components/launcher/AlphabetWave';
import LauncherIcon from '@/components/launcher/LauncherIcon';

export interface LauncherRow {
  id: string;
  slug: string;
  title: string;
  image_url?: string | null;
  created_at: string;
  category_ids?: string[] | null;
  section_ids?: string[] | null;
  [key: string]: unknown;
}

type Sort = 'tree' | 'new' | 'az';
type Table = 'blog_posts' | 'testimonies';

const BASE = 'id, slug, title, title_de, title_en, title_ro, title_ru, image_url, created_at, category_ids';
const FALLBACK = 'id, slug, title, image_url, created_at, category_ids';
const LOCALES: Record<string, string> = { de: 'de-DE', en: 'en-GB', ro: 'ro-RO', ru: 'ru-RU' };
const TEXT: Record<string, { tree: string; newest: string; az: string; all: string; empty: string; clear: string }> = {
  de: { tree: 'Rubriken', newest: 'Neueste', az: 'A–Z', all: 'Alle', empty: 'Nichts gefunden.', clear: 'Filter entfernen' },
  en: { tree: 'Sections', newest: 'Newest', az: 'A–Z', all: 'All', empty: 'Nothing found.', clear: 'Clear filter' },
  ro: { tree: 'Rubrici', newest: 'Cele mai noi', az: 'A–Z', all: 'Toate', empty: 'Nu am găsit nimic.', clear: 'Șterge filtrul' },
  ru: { tree: 'Рубрики', newest: 'Новые', az: 'А–Я', all: 'Все', empty: 'Ничего не найдено.', clear: 'Сбросить фильтр' },
};

const pill = 'inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors';
const pillOn = 'bg-black text-white dark:bg-white dark:text-black';
const pillOff = 'bg-black/[0.07] text-black dark:bg-white/10 dark:text-white';

interface Props {
  table?: Table;
  /** Inceputul adresei unui text, de pilda `/blogs`. */
  itemPath?: string;
  filterYear?: number | null;
  /** 0-11, ca in URL-ul arhivei (luna - 1). */
  filterMonth?: number | null;
  monthLabel?: string | null;
  /** Zeugnisse: cuprinsul pe rubrici; daca exista, el e modul de pornire. */
  renderTree?: (ctx: { rows: LauncherRow[]; titleOf: (r: LauncherRow) => string; loading: boolean }) => React.ReactNode;
  showSeries?: boolean;
}

export default function LauncherList({
  table = 'blog_posts',
  itemPath = '/blogs',
  filterYear = null,
  filterMonth = null,
  monthLabel = null,
  renderTree,
  showSeries = true,
}: Props) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const t = TEXT[lang];

  const [rows, setRows] = useState<LauncherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(renderTree ? 'tree' : 'new');
  const [active, setActive] = useState<string | null>(null);
  const pendingLetter = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchCategories().then((c) => alive && setCategories(c));
    (async () => {
      const sb = getSupabaseClient();
      const run = (cols: string) => sb.from(table).select(cols).eq('published', true).order('created_at', { ascending: false }).limit(1000);
      const attempts = table === 'testimonies' ? [`${BASE}, section_ids, sort_order`, `${BASE}, section_ids`, BASE, FALLBACK] : [BASE, FALLBACK];
      let data: unknown = null;
      let failed = true;
      for (const cols of attempts) {
        const res = await run(cols);
        if (!res.error) {
          data = res.data;
          failed = false;
          break;
        }
      }
      if (!alive) return;
      setRows(failed ? [] : ((data ?? []) as unknown as LauncherRow[]));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [table]);

  const titleOf = useRowTitles(rows, lang);

  const usedCategories = useMemo(() => {
    const counts = new Map<string, number>();
    rows.forEach((r) => (r.category_ids ?? []).forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
    return categories.filter((c) => (counts.get(c.id) ?? 0) > 0);
  }, [categories, rows]);

  const view = useMemo(() => {
    let list = rows;
    if (filterYear !== null && filterMonth !== null) {
      list = list.filter((r) => {
        const d = new Date(r.created_at);
        return d.getFullYear() === filterYear && d.getMonth() === filterMonth;
      });
    }
    if (category) list = list.filter((r) => (r.category_ids ?? []).includes(category));
    const items = list.map((r) => {
      const title = titleOf(r);
      return { row: r, title, letter: letterOf(title, lang) };
    });
    if (sort === 'az') {
      items.sort((a, b) => (a.title && b.title ? a.title.localeCompare(b.title, lang) : a.title ? -1 : b.title ? 1 : 0));
    } else {
      items.sort((a, b) => new Date(b.row.created_at).getTime() - new Date(a.row.created_at).getTime());
    }
    return items;
  }, [rows, filterYear, filterMonth, category, sort, titleOf, lang]);

  const letters = useMemo(() => alphabetFor(lang), [lang]);
  const available = useMemo(() => new Set(view.filter((i) => i.title).map((i) => i.letter)), [view]);

  const jumpTo = useCallback((letter: string) => {
    const el = document.querySelector<HTMLElement>(`[data-first-letter="${CSS.escape(letter)}"]`);
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, left: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // Dupa ce lista a trecut pe ordinea alfabetica, sarim la litera ceruta.
  useEffect(() => {
    if (sort !== 'az' || !pendingLetter.current) return;
    const letter = pendingLetter.current;
    pendingLetter.current = null;
    jumpTo(letter);
  }, [sort, view, jumpTo]);

  const select = useCallback(
    (letter: string) => {
      setActive(letter);
      if (sort !== 'az') {
        pendingLetter.current = letter;
        setSort('az');
      } else {
        jumpTo(letter);
      }
    },
    [sort, jumpTo],
  );

  const chooseCategory = (id: string | null) => {
    setCategory(id);
    if (id && sort === 'tree') setSort('new');
  };

  const firstOfLetter = new Set<string>();
  const inTree = sort === 'tree' && Boolean(renderTree);

  return (
    <div className="pb-28" data-testid="launcher-blogs">
      {monthLabel && (
        <div className="mb-3 flex items-center justify-center gap-3 text-sm text-black/70 dark:text-white/70">
          <span>{monthLabel}</span>
          <Link href={itemPath} className="rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-600 dark:text-red-400">
            ✕ {t.clear}
          </Link>
        </div>
      )}

      <div
        className="scrollbar-hide -mx-5 mb-4 flex snap-x items-center gap-1.5 overflow-x-auto px-5 pb-1"
        style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        data-testid="launcher-pills"
        data-tour="lb-pills"
      >
        {renderTree && (
          <button type="button" onClick={() => { setSort('tree'); setActive(null); setCategory(null); }} aria-pressed={inTree} className={`${pill} snap-start ${inTree ? pillOn : pillOff}`}>
            {t.tree}
          </button>
        )}
        <button type="button" onClick={() => { setSort('new'); setActive(null); }} aria-pressed={sort === 'new'} className={`${pill} snap-start ${sort === 'new' ? pillOn : pillOff}`}>
          {t.newest}
        </button>
        <button type="button" onClick={() => setSort('az')} aria-pressed={sort === 'az'} className={`${pill} snap-start ${sort === 'az' ? pillOn : pillOff}`}>
          {t.az}
        </button>
        {usedCategories.length > 0 && (
          <>
            <span className="mx-1 h-4 w-px shrink-0 bg-black/20 dark:bg-white/20" aria-hidden="true" />
            <button type="button" onClick={() => chooseCategory(null)} aria-pressed={category === null && !inTree} className={`${pill} snap-start ${category === null && !inTree ? pillOn : pillOff}`}>
              {t.all}
            </button>
            {usedCategories.map((c) => (
              <button key={c.id} type="button" onClick={() => chooseCategory(category === c.id ? null : c.id)} aria-pressed={category === c.id} className={`${pill} snap-start ${category === c.id ? pillOn : pillOff}`}>
                {categoryName(c, lang)}
              </button>
            ))}
          </>
        )}
      </div>

      {inTree ? (
        renderTree?.({ rows, titleOf, loading })
      ) : loading ? (
        <ul aria-busy="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className="flex items-center gap-4 py-2.5 pr-12">
              <div className="h-[46px] w-[46px] shrink-0 animate-pulse rounded-xl bg-black/10 dark:bg-white/10" />
              <div className="h-4 flex-1 animate-pulse rounded bg-black/10 dark:bg-white/10" />
            </li>
          ))}
        </ul>
      ) : view.length === 0 ? (
        <p className="py-16 text-center text-sm text-black/55 dark:text-white/55">{t.empty}</p>
      ) : (
        <ul>
          {view.map(({ row, title, letter }, rowIndex) => {
            const first = sort === 'az' && title !== '' && !firstOfLetter.has(letter);
            if (first) firstOfLetter.add(letter);
            return (
              <li key={row.id} data-first-letter={first ? letter : undefined} data-tour={rowIndex === 0 ? 'lb-row' : undefined}>
                <Link href={`${itemPath}/${row.slug}`} className="flex min-h-[62px] items-center gap-4 rounded-2xl py-2 pr-12 text-black transition-colors active:bg-black/[0.06] dark:text-white dark:active:bg-white/10">
                  <span className="relative flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/[0.06] text-black/50 dark:bg-white/10 dark:text-white/50">
                    {row.image_url ? <Image src={row.image_url} alt="" fill sizes="48px" className="object-cover" /> : <LauncherIcon id={table === 'testimonies' ? '/marturii' : '/blogs'} className="h-6 w-6" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    {title ? (
                      <span className="line-clamp-2 block text-[1.05rem] font-light leading-snug tracking-wide">{title}</span>
                    ) : (
                      <span className="block h-4 w-3/4 animate-pulse rounded bg-black/10 dark:bg-white/10" />
                    )}
                    <span className="mt-0.5 flex items-center gap-3 text-xs text-black/45 dark:text-white/45">
                      <span className="text-black/45 dark:text-white/45">{new Date(row.created_at).toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      <ReadTime table={table} id={row.id} lang={lang} />
                    </span>
                  </span>
                  <ReadTick href={`${itemPath}/${row.slug}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2">
        <ArchiveButton table={table} itemPath={itemPath} />
        {showSeries && <SeriesButton />}
      </div>

      {!inTree && !loading && view.length > 0 && <AlphabetWave letters={letters} available={available} active={active} onSelect={select} />}
    </div>
  );
}
