'use client';

// Marturiile fiecarei rubrici principale, in ordinea in care apar pe capitole (fara subrubrici), ca piese pentru playerul mic.

import { getSupabaseClient } from '@/lib/supabase';
import type { CatalogTrack } from '@/lib/audioCatalog';

export type TestimonyGroups = Record<string, CatalogTrack[]>;

type Result = PromiseLike<{ data: unknown; error: unknown }>;

let cache: Promise<Record<string, Record<string, unknown>[]>> | null = null;

/** Despre o marturie: capitolul ei, numarul din capitol, rubrica principala si imaginea (a capitolului, apoi a rubricii). */
export interface TestimonyMeta {
  chapterId: string;
  num: number;
  rubricId: string;
  image: string | null;
  /** Capitolul si toate sectiunile de deasupra lui, pana la rubrica principala. */
  chain: string[];
}
let metaBySlug: Record<string, TestimonyMeta> = {};

const SECTION_COLUMNS = ['id, parent_id, image_url', 'id, parent_id', 'id'];
const TESTIMONY_COLUMNS = [
  'id, slug, title, title_de, title_en, title_ru, image_url, created_at, category_ids, section_ids, sort_order',
  'id, slug, title, title_de, title_en, title_ru, image_url, created_at, category_ids, section_ids',
  'id, slug, title, image_url, created_at, section_ids',
];

/** Ordinea intr-o rubrica: cea aleasa din admin (`sort_order`), apoi cea mai veche prima. */
export const byOrder = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Number(a.sort_order ?? 1e9) - Number(b.sort_order ?? 1e9) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''));

/** Incearca seturile de coloane pe rand (cele noi lipsesc daca SQL-urile nu au fost rulate). */
async function load(sets: string[], run: (cols: string) => Result): Promise<Record<string, unknown>[]> {
  for (const cols of sets) {
    const res = await run(cols);
    if (!res.error) return (res.data ?? []) as Record<string, unknown>[];
  }
  return [];
}

function toTrack(r: Record<string, unknown>): CatalogTrack {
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
    ...(typeof r._chapterId === 'string' ? { chapterId: r._chapterId, num: Number(r._num ?? 0) } : {}),
  };
}

/** O piesa pentru playerul mic, dintr-un rand al listei de marturii (slug, titlu, imagine). */
export function testimonyTrack(r: { slug: string; title?: string | null; image_url?: string | null }): CatalogTrack {
  return toTrack({ slug: r.slug, title: r.title ?? '', image_url: r.image_url ?? null });
}

/** Rubrica principala (id) -> TOATE marturiile ei, in ordinea din cuprins: capitolele pe rand, iar in fiecare cele mai vechi primele. */
function fetchFullGroups(): Promise<Record<string, Record<string, unknown>[]>> {
  if (cache) return cache;
  cache = (async () => {
    try {
      const sb = getSupabaseClient();
      const sections = await load(SECTION_COLUMNS, (cols) =>
        sb.from('testimony_sections').select(cols).eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true }) as unknown as Result,
      );
      const rows = await load(TESTIMONY_COLUMNS, (cols) =>
        sb.from('testimonies').select(cols).eq('published', true).order('created_at', { ascending: true }).limit(1000) as unknown as Result,
      );

      const children = new Map<string, string[]>();
      const parentOf = new Map<string, string>();
      const imageOf = new Map<string, string>();
      const roots: string[] = [];
      for (const s of sections) {
        const id = s.id as string;
        const parent = (s.parent_id as string | null | undefined) ?? null;
        if (typeof s.image_url === 'string' && s.image_url) imageOf.set(id, s.image_url);
        if (parent) {
          children.set(parent, [...(children.get(parent) ?? []), id]);
          parentOf.set(id, parent);
        } else roots.push(id);
      }
      /** Imaginea capitolului; daca nu are, a rubricii de deasupra. */
      const sectionImage = (id: string): string | null => {
        let cur: string | undefined = id;
        for (let i = 0; cur && i < 6; i += 1) {
          const img = imageOf.get(cur);
          if (img) return img;
          cur = parentOf.get(cur);
        }
        return null;
      };
      const sectionChain = (id: string): string[] => {
        const out: string[] = [];
        let cur: string | undefined = id;
        for (let i = 0; cur && i < 8; i += 1) {
          out.push(cur);
          cur = parentOf.get(cur);
        }
        return out;
      };
      const meta: Record<string, TestimonyMeta> = {};
      const bySection = new Map<string, Record<string, unknown>[]>();
      for (const r of rows) {
        for (const sid of (r.section_ids as string[] | null) ?? []) bySection.set(sid, [...(bySection.get(sid) ?? []), r]);
      }
      bySection.forEach((list) => list.sort(byOrder));

      const out: Record<string, Record<string, unknown>[]> = {};
      for (const root of roots) {
        const seen = new Set<string>();
        const list: Record<string, unknown>[] = [];
        // Ca in cuprinsul de pe ecran: intai capitolele (subrubricile), apoi marturiile de pe nivelul respectiv.
        const walk = (id: string) => {
          (children.get(id) ?? []).forEach(walk);
          let n = 0;
          for (const r of bySection.get(id) ?? []) {
            const key = r.id as string;
            if (seen.has(key)) continue;
            seen.add(key);
            // Capitolul in care sta si numarul din capitol (de la 0), pentru afisarea „00, 01, 02”.
            list.push({ ...r, _chapterId: id, _num: n });
            meta[`m-${r.slug as string}`] = { chapterId: id, num: n, rubricId: root, image: sectionImage(id), chain: sectionChain(id) };
            n += 1;
          }
        };
        walk(root);
        out[root] = list;
      }
      metaBySlug = meta;
      return out;
    } catch {
      cache = null;
      return {};
    }
  })();
  return cache;
}

/** Capitol, numar, rubrica si imagine pentru fiecare marturie (cheia e `m-<slug>`, ca slug-ul audio). */
export async function fetchTestimonyMeta(): Promise<Record<string, TestimonyMeta>> {
  await fetchFullGroups();
  return metaBySlug;
}

/** Pentru playerul mic: prima parte a fiecarei rubrici, ca fereastra sa ramana usoara. */
export async function fetchTestimonyGroups(): Promise<TestimonyGroups> {
  const full = await fetchFullGroups();
  const out: TestimonyGroups = {};
  for (const [root, list] of Object.entries(full)) out[root] = list.slice(0, 120).map(toTrack);
  return out;
}

/** Lista oficiala a unei marturii: toata rubrica ei, in ordinea din cuprins, si locul marturiei in ea (pentru „Jetzt hören”: anterior / urmator corecte). */
export async function fetchTestimonyContext(rawSlug: string): Promise<{ rubricId: string; tracks: CatalogTrack[]; index: number } | null> {
  const full = await fetchFullGroups();
  for (const [root, list] of Object.entries(full)) {
    const index = list.findIndex((r) => r.slug === rawSlug);
    if (index >= 0) return { rubricId: root, tracks: list.map(toTrack), index };
  }
  return null;
}

/** Adresele (slug) tuturor marturiilor din rubrica in care se afla aceasta, in ordinea cuprinsului: pentru glisarea stanga / dreapta. */
export async function fetchTestimonyOrder(rawSlug: string): Promise<string[]> {
  const full = await fetchFullGroups();
  for (const list of Object.values(full)) {
    if (list.some((r) => r.slug === rawSlug)) return list.map((r) => r.slug as string);
  }
  return [];
}
