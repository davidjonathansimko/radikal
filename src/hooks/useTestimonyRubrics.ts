'use client';

// Rubricile principale ale marturilor (cu imaginea mica din admin), in limba cititorului.
// Folosit in fereastra playerului mic, langa „Ultimele bloguri" si „Serie".

import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { useTranslation } from '@/hooks/useTranslation';

export interface TestimonyRubric {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
}

const NAMES = 'name_ro, name_de, name_en, name_ru';
const COLUMN_SETS = [`id, slug, parent_id, image_url, ${NAMES}`, `id, slug, parent_id, ${NAMES}`, `id, slug, ${NAMES}`];

let cache: Promise<Record<string, unknown>[]> | null = null;

function fetchRubrics(): Promise<Record<string, unknown>[]> {
  if (cache) return cache;
  cache = (async () => {
    const sb = getSupabaseClient();
    const run = (cols: string) =>
      sb.from('testimony_sections').select(cols).eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true }) as unknown as PromiseLike<{
        data: unknown;
        error: { code?: string } | null;
      }>;
    let res = await run(COLUMN_SETS[0]);
    for (let i = 1; i < COLUMN_SETS.length && res.error && (res.error.code === '42703' || res.error.code === 'PGRST204'); i++) {
      res = await run(COLUMN_SETS[i]);
    }
    if (res.error) {
      cache = null;
      return [];
    }
    return ((res.data ?? []) as Record<string, unknown>[]).filter((r) => !r.parent_id);
  })();
  return cache;
}

export function useTestimonyRubrics(lang: string): TestimonyRubric[] {
  const { translateBatch } = useTranslation();
  const [list, setList] = useState<TestimonyRubric[]>([]);

  useEffect(() => {
    let alive = true;
    void fetchRubrics().then(async (rows) => {
      const mapped = rows.map((r) => {
        const own = String(r[`name_${lang}`] ?? '').trim();
        return {
          rubric: { id: r.id as string, slug: r.slug as string, name: own || String(r.name_ro ?? '').trim(), imageUrl: (r.image_url as string | null) || null },
          written: Boolean(own),
        };
      });
      if (!alive) return;
      setList(mapped.map((m) => m.rubric));
      if (lang === 'ro') return;
      const missing = mapped.filter((m) => !m.written);
      if (missing.length === 0) return;
      try {
        const out = await translateBatch(missing.map((m) => m.rubric.name), lang, 'ro');
        if (!alive) return;
        setList((prev) => prev.map((r) => {
          const i = missing.findIndex((m) => m.rubric.id === r.id);
          return i < 0 ? r : { ...r, name: out[i] || r.name };
        }));
      } catch {
        /* fara traducere, ramane originalul */
      }
    });
    return () => {
      alive = false;
    };
  }, [lang, translateBatch]);

  return list;
}
