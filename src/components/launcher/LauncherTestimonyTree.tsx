'use client';

// Zeugnisse in stil „launcher": cuprinsul pe rubrici (titlu -> capitole -> marturii), care se desfac la atingere.
// Rubrica principala e un card cu imagine mica (din admin); capitolele si marturiile se desfac in interiorul lui.
// Se incarca toate rubricile odata; marturiile vin din lista deja incarcata de `LauncherBlogs`.

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getSupabaseClient } from '@/lib/supabase';
import { useTranslation } from '@/hooks/useTranslation';
import { ReadTick } from '@/components/ReadMark';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import type { LauncherRow } from '@/components/launcher/LauncherBlogs';

interface SectionRow {
  id: string;
  slug: string;
  parent_id: string | null;
  image_url: string | null;
  name: string;
  description: string;
  written: boolean;
}

interface Node {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string | null;
  children: Node[];
  items: LauncherRow[];
}

const NAMES = 'name_ro, name_de, name_en, name_ru, description_ro, description_de, description_en, description_ru';
// De la cea mai noua schema la cea mai veche (daca SQL-urile nu au fost rulate inca).
const COLUMN_SETS = [`id, slug, parent_id, image_url, ${NAMES}`, `id, slug, parent_id, ${NAMES}`, `id, slug, ${NAMES}`];
const EMPTY: Record<string, string> = {
  de: 'Noch keine Rubriken.',
  en: 'No sections yet.',
  ro: 'Încă nu există rubrici.',
  ru: 'Рубрик пока нет.',
};

function total(node: Node): number {
  return node.items.length + node.children.reduce((sum, c) => sum + total(c), 0);
}

function Chevron({ open, className = 'h-4 w-4' }: { open: boolean; className?: string }) {
  return (
    <svg className={`${className} shrink-0 text-black/40 transition-transform duration-200 dark:text-white/40 ${open ? 'rotate-90' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Items({ node, depth, openIds, toggle, titleOf }: { node: Node; depth: number; openIds: Set<string>; toggle: (id: string) => void; titleOf: (r: LauncherRow) => string }) {
  return (
    <ul>
      {node.children.map((c) => (
        <Branch key={c.id} node={c} depth={depth + 1} openIds={openIds} toggle={toggle} titleOf={titleOf} />
      ))}
      {node.items.map((it) => {
        const title = titleOf(it);
        return (
          <li key={it.id}>
            <Link href={`/marturii/m/${it.slug}`} className="flex min-h-[46px] items-center gap-3 rounded-xl py-1.5 pr-2 text-black/85 transition-colors active:bg-black/[0.06] dark:text-white/85 dark:active:bg-white/10">
              <svg className="h-[18px] w-[18px] shrink-0 text-black/35 dark:text-white/35" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5" />
              </svg>
              {title ? <span className="line-clamp-2 min-w-0 flex-1 text-[0.98rem] font-light leading-snug">{title}</span> : <span className="block h-4 w-2/3 animate-pulse rounded bg-black/10 dark:bg-white/10" />}
              <ReadTick href={`/marturii/m/${it.slug}`} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Branch({ node, depth, openIds, toggle, titleOf }: { node: Node; depth: number; openIds: Set<string>; toggle: (id: string) => void; titleOf: (r: LauncherRow) => string }) {
  const open = openIds.has(node.id);
  const count = total(node);

  if (depth === 0) {
    return (
      <li className="mb-2.5 overflow-hidden rounded-2xl border border-black/10 bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.05]">
        <button
          type="button"
          onClick={() => toggle(node.id)}
          aria-expanded={open}
          className="flex min-h-[68px] w-full items-center gap-3.5 p-2.5 text-left text-black transition-colors active:bg-black/[0.05] dark:text-white dark:active:bg-white/10"
        >
          <span className="relative flex h-[50px] w-[50px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/[0.07] text-black/60 dark:bg-white/10 dark:text-white/60">
            {node.imageUrl ? <Image src={node.imageUrl} alt="" fill sizes="52px" className="object-cover" /> : <LauncherIcon id="/marturii" className="h-6 w-6" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-[1.1rem] font-light leading-snug tracking-wide">{node.name}</span>
            {node.description && <span className="mt-0.5 line-clamp-1 block text-xs text-black/50 dark:text-white/50">{node.description}</span>}
          </span>
          {count > 0 && <span className="shrink-0 rounded-full bg-black/[0.07] px-2 py-0.5 text-xs tabular-nums text-black/55 dark:bg-white/10 dark:text-white/55">{count}</span>}
          <Chevron open={open} />
        </button>
        {open && (
          <div className="animate-fadeIn border-t border-black/10 px-2.5 pb-2 pt-1 dark:border-white/10">
            <Items node={node} depth={depth} openIds={openIds} toggle={toggle} titleOf={titleOf} />
          </div>
        )}
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => toggle(node.id)}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center gap-3 rounded-xl py-1.5 text-left text-black transition-colors active:bg-black/[0.06] dark:text-white dark:active:bg-white/10"
      >
        <Chevron open={open} />
        <span className="line-clamp-2 min-w-0 flex-1 text-[1.02rem] font-normal leading-snug tracking-wide">{node.name}</span>
        {count > 0 && <span className="shrink-0 text-xs tabular-nums text-black/40 dark:text-white/40">{count}</span>}
      </button>
      {open && (
        <div className="animate-fadeIn ml-2 border-l border-black/15 pl-3 dark:border-white/15">
          <Items node={node} depth={depth} openIds={openIds} toggle={toggle} titleOf={titleOf} />
        </div>
      )}
    </li>
  );
}

export default function LauncherTestimonyTree({
  rows,
  titleOf,
  loading,
  lang,
}: {
  rows: LauncherRow[];
  titleOf: (r: LauncherRow) => string;
  loading: boolean;
  lang: string;
}) {
  const { translateBatch } = useTranslation();
  const [sections, setSections] = useState<SectionRow[] | null>(null);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = getSupabaseClient();
      const run = (cols: string) =>
        sb.from('testimony_sections').select(cols).eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true }) as unknown as PromiseLike<{
          data: unknown;
          error: { code?: string } | null;
        }>;
      let res = await run(COLUMN_SETS[0]);
      // Coloanele noi lipsesc daca SQL-urile (imagini, subrubrici) nu au fost rulate: incercam schema mai veche.
      for (let i = 1; i < COLUMN_SETS.length && res.error && (res.error.code === '42703' || res.error.code === 'PGRST204'); i++) {
        res = await run(COLUMN_SETS[i]);
      }
      if (!alive) return;
      const list = (res.error ? [] : ((res.data ?? []) as unknown as Record<string, unknown>[])).map((r) => {
        const mine = (k: string) => String(r[`${k}_${lang}`] ?? '').trim();
        return {
          id: r.id as string,
          slug: r.slug as string,
          parent_id: (r.parent_id as string | null) ?? null,
          image_url: (r.image_url as string | null) || null,
          name: mine('name') || String(r.name_ro ?? '').trim(),
          description: mine('description') || String(r.description_ro ?? '').trim(),
          written: Boolean(mine('name')),
        };
      });
      setSections(list);

      // Ce n-ai scris tu pentru limba cititorului se cere de la DeepL.
      if (lang !== 'ro') {
        const missing = list.filter((s) => !s.written);
        if (missing.length > 0) {
          try {
            const out = await translateBatch(missing.flatMap((s) => [s.name, s.description]), lang, 'ro');
            if (!alive) return;
            setSections((prev) =>
              (prev ?? []).map((s) => {
                const i = missing.findIndex((m) => m.id === s.id);
                return i < 0 ? s : { ...s, name: out[i * 2] || s.name, description: s.description ? out[i * 2 + 1] || s.description : '' };
              }),
            );
          } catch {
            /* fara traducere, ramane originalul */
          }
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [lang, translateBatch]);

  const roots = useMemo(() => {
    if (!sections) return [];
    const byId = new Map<string, Node>(sections.map((s) => [s.id, { id: s.id, slug: s.slug, name: s.name, description: s.description, imageUrl: s.image_url, children: [], items: [] }]));
    const top: Node[] = [];
    sections.forEach((s) => {
      const node = byId.get(s.id) as Node;
      const parent = s.parent_id ? byId.get(s.parent_id) : undefined;
      (parent ? parent.children : top).push(node);
    });
    // Marturiile cele mai vechi primele, ca punctele unui capitol sa urmeze ordinea scrisa.
    const sorted = rows.slice().sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    sorted.forEach((r) => (r.section_ids ?? []).forEach((sid) => byId.get(sid)?.items.push(r)));
    return top;
  }, [sections, rows]);

  // O singura rubrica principala se desface singura, ca sa vezi imediat capitolele.
  useEffect(() => {
    if (roots.length === 1) setOpenIds((prev) => (prev.size === 0 ? new Set([roots[0].id]) : prev));
  }, [roots]);

  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (loading || sections === null) {
    return (
      <ul aria-busy="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <li key={i} className="mb-2.5 h-[68px] animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
        ))}
      </ul>
    );
  }

  if (roots.length === 0) return <p className="py-16 text-center text-sm text-black/55 dark:text-white/55">{EMPTY[lang]}</p>;

  return (
    <ul data-testid="launcher-tree">
      {roots.map((r) => (
        <Branch key={r.id} node={r} depth={0} openIds={openIds} toggle={toggle} titleOf={titleOf} />
      ))}
    </ul>
  );
}
