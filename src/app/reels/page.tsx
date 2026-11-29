'use client';

// Pasul 2911000 — pagina „Reels": lista reels-urilor, ca la YouTube Shorts.
// Sus: titlul paginii (din bara de meniu), apoi sortarea (cele mai noi / populare / vechi) si categoriile
// (aceleasi ca la bloguri), apoi o retea de coperti. O atingere deschide reel-ul; urmatoarele vin in ordinea listei.
// Butonul Reels din bara de jos ramane neschimbat: deschide reels-urile amestecate.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/hooks/useLanguage';
import { useRouteProtection } from '@/hooks/useRouteProtection';
import { useTranslation } from '@/hooks/useTranslation';
import HomeButtonGate from '@/components/HomeButtonGate';
import UpLink from '@/components/content/UpLink';
import PageTour from '@/components/PageTour';
import { getReelsTour, TOUR_IDS } from '@/lib/tours';
import { createClient } from '@/lib/supabase';
import { fetchCategories, categoryName, type Category } from '@/lib/categories';
import { fetchEnabledPages } from '@/lib/pageSettings';
import { usePageText } from '@/lib/pageContent';
import { registerPageDefaults } from '@/lib/pageDefaults';
import { REELS_TEXTS } from '@/lib/pageTexts/reels';

// GSAP vine odata cu modalul: se incarca abia cand deschizi un reel.
const ReelsModal = dynamic(() => import('@/components/ReelsModal'), { ssr: false });

registerPageDefaults('reels', REELS_TEXTS);

interface ReelRow {
  id: string;
  content: string;
  reference: string | null;
  background_image_url: string | null;
  background_opacity: number | null;
  likes_count: number | null;
  reel_number: number | null;
  created_at: string | null;
  sort_order: number | null;
  category_ids?: string[] | null;
  manual_pages?: string[] | null;
  uppercase_text?: boolean | null;
  effect_bw?: boolean | null;
  [key: string]: unknown;
}

type Sort = 'new' | 'popular' | 'old';

const PAGE_SIZE = 12;

const pill = 'inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition-colors';
const pillOn = 'bg-black text-white dark:bg-white dark:text-black';
const pillOff = 'bg-black/[0.08] text-black dark:bg-white/10 dark:text-white';

function clip(s: string, n = 90): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

/** Textul de pe coperta, in limba cititorului; cat nu e tradus, gol (nu aratam romana pe nepusa masa). */
function useExcerpts(rows: ReelRow[], lang: string): (r: ReelRow) => string {
  const { translateBatch } = useTranslation();
  const [translated, setTranslated] = useState<Record<string, string>>({});

  const roText = useCallback((r: ReelRow) => {
    const first = Array.isArray(r.manual_pages) ? r.manual_pages.find((p) => typeof p === 'string' && p.trim()) : '';
    return (first || r.content || '').trim();
  }, []);

  const savedOf = useCallback(
    (r: ReelRow) => {
      if (lang === 'ro') return roText(r);
      const saved = r[`content_${lang}`];
      if (typeof saved === 'string' && saved.trim()) {
        const manual = Array.isArray(r.manual_pages) && r.manual_pages.length > 0;
        return (manual ? saved.split('\n').find((l) => l.trim()) : saved) ?? '';
      }
      return '';
    },
    [lang, roText],
  );

  useEffect(() => {
    if (lang === 'ro') return;
    const missing = rows.filter((r) => !savedOf(r) && translated[`${r.id}:${lang}`] === undefined && roText(r));
    if (missing.length === 0) return;
    let alive = true;
    translateBatch(missing.map((r) => clip(roText(r))), lang, 'ro')
      .catch(() => [] as string[])
      .then((out) => {
        if (!alive) return;
        setTranslated((prev) => {
          const next = { ...prev };
          missing.forEach((r, i) => {
            next[`${r.id}:${lang}`] = (out[i] || '').trim() || clip(roText(r));
          });
          return next;
        });
      });
    return () => {
      alive = false;
    };
  }, [rows, lang, savedOf, roText, translated, translateBatch]);

  return useCallback(
    (r: ReelRow) => {
      const text = savedOf(r) || translated[`${r.id}:${lang}`] || '';
      const out = clip(text);
      return r.uppercase_text ? out.toLocaleUpperCase() : out;
    },
    [savedOf, translated, lang],
  );
}

function HeartIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

export default function ReelsPage() {
  const { isAllowed, isChecking } = useRouteProtection();
  const router = useRouter();
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const t = usePageText('reels', REELS_TEXTS, language) as Record<string, string>;

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [rows, setRows] = useState<ReelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sort, setSort] = useState<Sort>('new');
  const [category, setCategory] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // Pagina porneste/opreste din Setari -> Pagini, ca Andacht si Vers des Tages.
  useEffect(() => {
    let alive = true;
    void fetchEnabledPages().then((on) => {
      if (!alive) return;
      const ok = on.has('reels');
      setEnabled(ok);
      if (!ok) router.replace('/');
    });
    return () => {
      alive = false;
    };
  }, [router]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchCategories().then((c) => alive && setCategories(c));
    (async () => {
      const { data, error } = await createClient().from('reels').select('*').eq('published', true).limit(500);
      if (!alive) return;
      setRows(error ? [] : ((data ?? []) as unknown as ReelRow[]));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [enabled]);

  useEffect(() => {
    document.title = 'Reels | RADIKAL';
    return () => {
      document.title = 'RADIKAL';
    };
  }, []);

  const usedCategories = useMemo(() => {
    const counts = new Map<string, number>();
    rows.forEach((r) => (r.category_ids ?? []).forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
    return categories.filter((c) => (counts.get(c.id) ?? 0) > 0);
  }, [categories, rows]);

  const list = useMemo(() => {
    const time = (r: ReelRow) => new Date(r.created_at ?? 0).getTime();
    const filtered = category ? rows.filter((r) => (r.category_ids ?? []).includes(category)) : rows.slice();
    if (sort === 'popular') return filtered.sort((a, b) => (b.likes_count ?? 0) - (a.likes_count ?? 0) || time(b) - time(a));
    if (sort === 'old') return filtered.sort((a, b) => time(a) - time(b));
    return filtered.sort((a, b) => time(b) - time(a));
  }, [rows, sort, category]);

  useEffect(() => setVisible(PAGE_SIZE), [sort, category]);

  // Mai multe coperti cand ajungi jos.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || visible >= list.length) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible((v) => v + PAGE_SIZE), { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible, list.length]);

  const shown = list.slice(0, visible);
  const excerptOf = useExcerpts(shown, lang);
  const reelsTour = useMemo(() => getReelsTour(), []);

  if (isChecking || !isAllowed || enabled === null || enabled === false) return null;

  const sorts: { id: Sort; label: string }[] = [
    { id: 'new', label: t.sortNew },
    { id: 'popular', label: t.sortPopular },
    { id: 'old', label: t.sortOld },
  ];

  return (
    <div className="min-h-screen pb-10 pt-3 lg:py-12">
      <div className="mx-auto max-w-3xl px-3 sm:px-4">
        <HomeButtonGate>
          <UpLink href="/" className="mb-3 hidden text-sm text-black/60 transition-colors hover:text-black dark:text-white/60 dark:hover:text-white lg:inline-block">
            ← {t.home}
          </UpLink>
        </HomeButtonGate>

        <h1 className="sr-only">{t.heading}</h1>

        {/* Sortarea si categoriile pe acelasi rand, care se gliseaza stanga-dreapta. */}
        <div
          className="scrollbar-hide -mx-3 mb-3 flex snap-x items-center gap-1.5 overflow-x-auto px-3 pb-0.5 sm:-mx-4 sm:px-4"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
        >
          <div data-tour="reels-sort" className="flex shrink-0 items-center gap-1.5">
            {sorts.map((s) => (
              <button key={s.id} type="button" onClick={() => setSort(s.id)} aria-pressed={sort === s.id} className={`${pill} snap-start ${sort === s.id ? pillOn : pillOff}`} style={{ minHeight: 32 }}>
                {s.label}
              </button>
            ))}
          </div>

          {usedCategories.length > 0 && (
            <div data-tour="reels-cats" className="flex shrink-0 items-center gap-1.5" aria-label={t.categories}>
              <span className="mx-0.5 h-4 w-px shrink-0 bg-black/20 dark:bg-white/20" aria-hidden="true" />
              <button type="button" onClick={() => setCategory(null)} aria-pressed={category === null} className={`${pill} snap-start ${category === null ? pillOn : pillOff}`} style={{ minHeight: 32 }}>
                {t.all}
              </button>
              {usedCategories.map((c) => (
                <button key={c.id} type="button" onClick={() => setCategory(category === c.id ? null : c.id)} aria-pressed={category === c.id} className={`${pill} snap-start ${category === c.id ? pillOn : pillOff}`} style={{ minHeight: 32 }}>
                  {categoryName(c, lang)}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-1" aria-busy="true">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="aspect-[9/13] animate-pulse rounded-md bg-black/10 dark:bg-white/10" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <p className="py-16 text-center text-sm text-black/55 dark:text-white/55">{category ? t.emptyCategory : t.empty}</p>
        ) : (
          <>
            <ul data-tour="reels-grid" className="grid select-none grid-cols-3 gap-1" style={{ WebkitTouchCallout: 'none' }}>
              {shown.map((r, i) => {
                const text = excerptOf(r);
                const opacity = Math.min(1, Math.max(0.45, (r.background_opacity ?? 15) / 100));
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(r.id)}
                      aria-label={`${t.open}: ${text}`}
                      data-tour={i === 0 ? 'reels-tile' : undefined}
                      className="force-white-text group relative block aspect-[9/13] w-full overflow-hidden rounded-md bg-black text-left"
                      style={{ minHeight: 0 }}
                    >
                      {r.background_image_url && (
                        <Image
                          src={r.background_image_url}
                          alt=""
                          fill
                          sizes="(max-width: 768px) 34vw, 240px"
                          className="object-cover transition-transform duration-300 group-active:scale-105"
                          style={{ opacity, filter: r.effect_bw ? 'grayscale(1)' : undefined }}
                        />
                      )}
                      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/35" aria-hidden="true" />
                      <span className="absolute inset-0 flex items-center justify-center px-2 text-center">
                        <span className="line-clamp-5 font-cinzel text-[10px] italic leading-snug text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] sm:text-xs">{text}</span>
                      </span>
                      <span className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between text-[10px] font-semibold text-white/90">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <HeartIcon />
                          {r.likes_count ?? 0}
                        </span>
                        <span className="tracking-widest text-white/60">R{String(r.reel_number ?? 0).padStart(2, '0')}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {visible < list.length && <div ref={sentinel} className="h-10" aria-hidden="true" />}
          </>
        )}
      </div>

      <PageTour id={TOUR_IDS.reels} steps={reelsTour} />

      {openId && <ReelsModal isOpen onClose={() => setOpenId(null)} startReelId={openId} reelIds={list.map((r) => r.id)} />}
    </div>
  );
}
