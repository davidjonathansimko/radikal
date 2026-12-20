'use client';

// Zeugnisse in playerul mic: coperta ia imaginea capitolului (sau a rubricii), iar peste ea apare cifra romana a capitolului
// („P" la Prolog) sau, la cerere, „KAPITEL 1 / 05" si numele rubricii. Totul se alege din admin.

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { fetchTestimonyMeta, type TestimonyMeta } from '@/lib/testimonyCatalog';
import { useSectionNames } from '@/hooks/useSectionNames';
import { useUiSettings, type TestCoverText } from '@/lib/uiSettings';

export interface CoverInfo {
  mode: TestCoverText;
  /** Cifra romana (sau litera, la Prolog). */
  badge: string;
  /** „Kapitel 1" / „Prolog". */
  chapter: string;
  /** „05". */
  num: string;
  /** Numele rubricii principale („Auch heute noch!"). */
  rubric: string;
}

interface TrackLike {
  slug: string;
  table?: string;
  imageUrl?: string | null;
  chapterId?: string;
  chapter?: string;
  num?: number;
}

const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

export function toRoman(n: number): string {
  let out = '';
  let rest = n;
  for (const [v, s] of ROMAN) {
    while (rest >= v) {
      out += s;
      rest -= v;
    }
  }
  return out;
}

/** „Kapitel 1: Der alte Elisei – …" -> „Kapitel 1"; „Prolog" ramane „Prolog". */
export function chapterShort(name?: string): string {
  return (name ?? '').split(/\s*[:–—]\s*/)[0].trim();
}

/** Cifra romana a capitolului din nume; fara cifra (Prolog) se ia prima litera. */
export function chapterBadge(name?: string): string {
  const short = chapterShort(name);
  const digits = /(\d+)/.exec(short);
  if (digits) return toRoman(Number(digits[1]));
  return short.charAt(0).toUpperCase();
}

export type Enrich = <T extends TrackLike>(t: T) => T & { cover?: CoverInfo };

const identity: Enrich = (t) => t;
const EnrichContext = createContext<Enrich>(identity);
export const TestimonyEnrichProvider = EnrichContext.Provider;
export const useEnrich = () => useContext(EnrichContext);

export function useTestimonyEnrich(lang: string): Enrich {
  const ui = useUiSettings();
  const names = useSectionNames(lang);
  const [meta, setMeta] = useState<Record<string, TestimonyMeta> | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchTestimonyMeta().then((m) => alive && setMeta(m));
    return () => {
      alive = false;
    };
  }, []);

  return useMemo<Enrich>(
    () => (t) => {
      if (t.table !== 'testimonies' && !t.slug.startsWith('m-')) return t;
      const m = meta?.[t.slug];
      const chapterId = t.chapterId ?? m?.chapterId;
      if (!chapterId) return t;
      const name = t.chapter || names[chapterId] || '';
      const image = t.imageUrl || (ui.testCoverImage ? m?.image ?? null : null);
      const num = t.num ?? m?.num ?? 0;
      return {
        ...t,
        imageUrl: image,
        chapterId,
        chapter: name,
        num,
        cover: { mode: ui.testCoverText, badge: chapterBadge(name), chapter: chapterShort(name), num: String(num).padStart(2, '0'), rubric: m ? names[m.rubricId] ?? '' : '' },
      };
    },
    [meta, names, ui.testCoverImage, ui.testCoverText],
  );
}
