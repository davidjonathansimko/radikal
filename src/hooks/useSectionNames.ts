'use client';

// Numele tuturor rubricilor si capitolelor din Zeugnisse (id -> nume), in limba cititorului.
// Folosit de playerul mic ca sa arate capitolele (Prolog, Kapitel 1...) in lista care ruleaza.

import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { useTranslation } from '@/hooks/useTranslation';

let cache: Promise<Record<string, unknown>[]> | null = null;

function fetchAll(): Promise<Record<string, unknown>[]> {
  if (cache) return cache;
  cache = (async () => {
    const { data, error } = await getSupabaseClient()
      .from('testimony_sections')
      .select('id, name_ro, name_de, name_en, name_ru')
      .eq('published', true);
    if (error) {
      cache = null;
      return [];
    }
    return (data ?? []) as Record<string, unknown>[];
  })();
  return cache;
}

export function useSectionNames(lang: string, enabled = true): Record<string, string> {
  const { translateBatch } = useTranslation();
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchAll().then(async (rows) => {
      const mapped = rows.map((r) => {
        const own = String(r[`name_${lang}`] ?? '').trim();
        return { id: r.id as string, name: own || String(r.name_ro ?? '').trim(), written: Boolean(own) };
      });
      if (!alive) return;
      setNames(Object.fromEntries(mapped.map((m) => [m.id, m.name])));
      if (lang === 'ro') return;
      const missing = mapped.filter((m) => !m.written && m.name);
      if (missing.length === 0) return;
      try {
        const out = await translateBatch(missing.map((m) => m.name), lang, 'ro');
        if (!alive) return;
        setNames((prev) => {
          const next = { ...prev };
          missing.forEach((m, i) => {
            if (out[i]) next[m.id] = out[i];
          });
          return next;
        });
      } catch {
        /* fara traducere, ramane originalul */
      }
    });
    return () => {
      alive = false;
    };
  }, [lang, enabled, translateBatch]);

  return names;
}
