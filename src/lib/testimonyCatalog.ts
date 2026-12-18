'use client';

// Marturiile fiecarei rubrici principale, in ordinea in care apar pe capitole (fara subrubrici), ca piese pentru playerul mic.

import { getSupabaseClient } from '@/lib/supabase';
import type { CatalogTrack } from '@/lib/audioCatalog';

export type TestimonyGroups = Record<string, CatalogTrack[]>;

type Result = PromiseLike<{ data: unknown; error: unknown }>;

let cache: Promise<TestimonyGroups> | null = null;

const SECTION_COLUMNS = ['id, parent_id', 'id'];
const TESTIMONY_COLUMNS = ['id, slug, title, title_de, title_en, title_ru, image_url, created_at, category_ids, section_ids', 'id, slug, title, image_url, created_at, section_ids'];

/** Incearca seturile de coloane pe rand (cele noi lipsesc daca SQL-urile nu au fost rulate). */
async function load(sets: string[], run: (cols: string) => Result): Promise<Record<string, unknown>[]> {
  for (const cols of sets) {
    const res = await run(cols);
    if (!res.error) return (res.data ?? []) as Record<string, unknown>[];
  }
  return [];
}

/** Rubrica principala (id) -> marturiile ei, in ordinea capitolelor; cele mai vechi primele in fiecare capitol. */
export function fetchTestimonyGroups(): Promise<TestimonyGroups> {
  if (cache) return cache;
  cache = (async () => {
    try {
      const sb = getSupabaseClient();
      const sections = await load(SECTION_COLUMNS, (cols) =>
        sb.from('testimony_sections').select(cols).eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true }) as unknown as Result,
      );
      const rows = await load(TESTIMONY_COLUMNS, (cols) =>
        sb.from('testimonies').select(cols).eq('published', true).order('created_at', { ascending: true }).limit(500) as unknown as Result,
      );

      const children = new Map<string, string[]>();
      const roots: string[] = [];
      for (const s of sections) {
        const id = s.id as string;
        const parent = (s.parent_id as string | null | undefined) ?? null;
        if (parent) children.set(parent, [...(children.get(parent) ?? []), id]);
        else roots.push(id);
      }
      const bySection = new Map<string, Record<string, unknown>[]>();
      for (const r of rows) {
        for (const sid of (r.section_ids as string[] | null) ?? []) bySection.set(sid, [...(bySection.get(sid) ?? []), r]);
      }

      const toTrack = (r: Record<string, unknown>): CatalogTrack => {
        const slug = r.slug as string;
        return {
          slug: `m-${slug}`,
          audioSlug: `m-${slug}`,
          rawSlug: slug,
          table: 'testimonies',
          title: (r.title as string) ?? '',
          titles: { de: r.title_de as string, en: r.title_en as string, ru: r.title_ru as string },
          categoryIds: (r.category_ids as string[] | null) ?? [],
          href: `/marturii/m/${slug}`,
          imageUrl: (r.image_url as string | null) ?? null,
        };
      };

      const out: TestimonyGroups = {};
      for (const root of roots) {
        const seen = new Set<string>();
        const list: CatalogTrack[] = [];
        const walk = (id: string) => {
          for (const r of bySection.get(id) ?? []) {
            const key = r.id as string;
            if (seen.has(key)) continue;
            seen.add(key);
            list.push(toTrack(r));
          }
          (children.get(id) ?? []).forEach(walk);
        };
        walk(root);
        // Prima parte a rubricii, ca fereastra sa ramana usoara si traducerea titlurilor sa nu fie uriasa.
        out[root] = list.slice(0, 40);
      }
      return out;
    } catch {
      cache = null;
      return {};
    }
  })();
  return cache;
}
