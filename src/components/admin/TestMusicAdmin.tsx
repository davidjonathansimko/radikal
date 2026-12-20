'use client';

// Admin: muzica de fundal sub vocea din Zeugnisse. Melodia se incarca sau se ia de la Reels; volumul se aude pe loc, daca ruleaza ceva.

import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase';
import type { TestMusic } from '@/lib/uiSettings';
import MediaUpload from './MediaUpload';

interface Sec {
  id: string;
  parent_id: string | null;
  name: string;
}
interface Item {
  slug: string;
  title: string;
  section_ids: string[];
}
interface Song {
  url: string;
  title: string;
}

const box = 'rounded-lg border border-black/10 p-2.5 dark:border-white/15';

export default function TestMusicAdmin({ value, onChange }: { value: TestMusic; onChange: (v: TestMusic) => void }) {
  const [sections, setSections] = useState<Sec[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const set = (patch: Partial<TestMusic>) => onChange({ ...value, ...patch });

  useEffect(() => {
    let alive = true;
    void (async () => {
      const sb = createClient();
      const [sec, tes, reels] = await Promise.all([
        sb.from('testimony_sections').select('id, parent_id, name_ro, sort_order').order('sort_order', { ascending: true }),
        sb.from('testimonies').select('slug, title, section_ids, sort_order, created_at').order('created_at', { ascending: true }).limit(1000),
        sb.from('reels').select('title, audio_url').not('audio_url', 'is', null).limit(300),
      ]);
      if (!alive) return;
      setSections(((sec.data ?? []) as { id: string; parent_id: string | null; name_ro: string | null }[]).map((r) => ({ id: r.id, parent_id: r.parent_id ?? null, name: r.name_ro || '(fără nume)' })));
      setItems(
        ((tes.data ?? []) as { slug: string; title: string | null; section_ids: string[] | null; sort_order?: number | null }[])
          .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9))
          .map((r) => ({ slug: r.slug, title: r.title || r.slug, section_ids: r.section_ids ?? [] })),
      );
      const seen = new Set<string>();
      const list: Song[] = [];
      for (const r of (reels.data ?? []) as { title: string | null; audio_url: string | null }[]) {
        if (r.audio_url && !seen.has(r.audio_url)) {
          seen.add(r.audio_url);
          list.push({ url: r.audio_url, title: r.title || 'Reel fără titlu' });
        }
      }
      setSongs(list);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const parentOf = useMemo(() => new Map(sections.map((s) => [s.id, s.parent_id])), [sections]);
  const picked = useMemo(() => new Set(value.sectionIds), [value.sectionIds]);
  /** Rubrica sau capitolul de deasupra e deja ales: marturiile lui se aud oricum. */
  const covered = (id: string): boolean => {
    let cur: string | null | undefined = id;
    for (let i = 0; cur && i < 8; i += 1) {
      if (picked.has(cur)) return true;
      cur = parentOf.get(cur);
    }
    return false;
  };
  const toggleSection = (id: string) => set({ sectionIds: picked.has(id) ? value.sectionIds.filter((x) => x !== id) : [...value.sectionIds, id] });
  const toggleSlug = (slug: string) => set({ slugs: value.slugs.includes(slug) ? value.slugs.filter((x) => x !== slug) : [...value.slugs, slug] });

  const renderSection = (sec: Sec): React.ReactNode => {
    const kids = sections.filter((s) => s.parent_id === sec.id);
    const own = items.filter((it) => it.section_ids.includes(sec.id));
    if (kids.length === 0 && own.length === 0) return null;
    const all = covered(sec.id);
    return (
      <details key={sec.id} className="rounded-lg border border-black/10 dark:border-white/15">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-2 text-sm font-semibold text-black dark:text-white [&::-webkit-details-marker]:hidden">
          <input
            type="checkbox"
            checked={all}
            disabled={all && !picked.has(sec.id)}
            onChange={() => toggleSection(sec.id)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Toată secțiunea ${sec.name}`}
          />
          <span data-no-translate className="min-w-0 flex-1">{sec.name}</span>
          <span className="text-xs font-normal text-black/55 dark:text-white/55">{all ? 'tot' : own.filter((it) => value.slugs.includes(it.slug)).length > 0 ? 'parțial' : ''}</span>
        </summary>
        <div className="space-y-2 px-2 pb-2">
          {kids.map((k) => renderSection(k))}
          {own.length > 0 && (
            <ul className="space-y-1">
              {own.map((it) => {
                const on = all || value.slugs.includes(it.slug);
                return (
                  <li key={`${sec.id}-${it.slug}`}>
                    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm text-black dark:text-white">
                      <input type="checkbox" checked={on} disabled={all} onChange={() => toggleSlug(it.slug)} />
                      <span data-no-translate className="min-w-0 flex-1 truncate">{it.title}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </details>
    );
  };

  const chosenCount = value.sectionIds.length + value.slugs.length;

  return (
    <div className="space-y-3">
      <label className={`flex cursor-pointer items-start gap-3 ${box}`}>
        <input type="checkbox" checked={value.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="mt-1" />
        <span>
          <span className="block text-sm font-semibold text-black dark:text-white">Muzică de fundal sub vocea din Zeugnisse</span>
          <span className="block text-xs text-black/55 dark:text-white/55">Se aude doar când vocea rulează în playerul mic, se oprește odată cu ea (pauză, sfârșit) și nu se aude la Reels, la povestea „Entdecke radikal” sau în afara Zeugnisse.</span>
        </span>
      </label>

      <div className={`space-y-2 ${box}`}>
        <p className="text-sm font-semibold text-black dark:text-white">Melodia</p>
        <MediaUpload label="Încarcă o melodie (mp3, m4a…)" kind="audio" value={value.url} onChange={(url) => set({ url })} folder="muzica-zeugnisse" />
        {songs.length > 0 && (
          <label className="block text-xs text-black/60 dark:text-white/60">
            …sau ia una din Reels
            <select
              className="mt-1 block w-full rounded-lg border border-black/15 bg-white p-2 text-sm text-black dark:border-white/20 dark:bg-black dark:text-white"
              value={songs.some((x) => x.url === value.url) ? value.url : ''}
              onChange={(e) => e.target.value && set({ url: e.target.value })}
            >
              <option value="">— alege —</option>
              {songs.map((x) => (
                <option key={x.url} value={x.url} data-no-translate>
                  {x.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {value.url && (
          <div>
            <audio src={value.url} controls preload="none" className="mt-1 h-9 w-full" />
            <button type="button" onClick={() => set({ url: '' })} className="mt-1 text-xs text-black/60 underline dark:text-white/60">
              Scoate melodia
            </button>
          </div>
        )}
      </div>

      <div className={box}>
        <label className="block text-sm font-semibold text-black dark:text-white">
          Volumul muzicii: {value.volume}%
          <input type="range" min={0} max={100} step={1} value={value.volume} onChange={(e) => set({ volume: Number(e.target.value) })} className="mt-2 w-full" />
        </label>
        <p className="mt-1 text-xs text-black/55 dark:text-white/55">Recomandat 10–20%, ca vocea să rămână clară. Dacă ascultă ceva acum, schimbarea se aude pe loc. Pe iPhone, browserul nu permite reglarea volumului muzicii (se aude la volumul telefonului).</p>
      </div>

      <div className={`space-y-2 ${box}`}>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={value.fade} onChange={(e) => set({ fade: e.target.checked })} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">Pornește și se stinge lin</span>
            <span className="block text-xs text-black/55 dark:text-white/55">Muzica intră și iese în ~1 secundă, nu brusc.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={value.restart} onChange={(e) => set({ restart: e.target.checked })} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">Reîncepe la fiecare mărturie</span>
            <span className="block text-xs text-black/55 dark:text-white/55">Oprit = melodia curge neîntrerupt prin toată lista (recomandat).</span>
          </span>
        </label>
      </div>

      <div className={`space-y-2 ${box}`}>
        <p className="text-sm font-semibold text-black dark:text-white">Unde se aude</p>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="radio" name="test-music-scope" checked={value.scope === 'all'} onChange={() => set({ scope: 'all' })} className="mt-1" />
          <span className="text-sm text-black dark:text-white">La toate mărturiile</span>
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="radio" name="test-music-scope" checked={value.scope === 'selected'} onChange={() => set({ scope: 'selected' })} className="mt-1" />
          <span className="text-sm text-black dark:text-white">Doar la ce aleg eu {value.scope === 'selected' && <span className="text-xs text-black/55 dark:text-white/55">({chosenCount} alese)</span>}</span>
        </label>
        {value.scope === 'selected' && (
          <div className="space-y-2">
            <p className="text-xs text-black/55 dark:text-white/55">Bifează o rubrică sau un capitol întreg, sau deschide-l și bifează doar mărturiile dorite.</p>
            {sections.length === 0 ? <p className="text-xs text-black/50 dark:text-white/50">Se încarcă…</p> : sections.filter((s) => !s.parent_id).map((s) => renderSection(s))}
            {chosenCount > 0 && (
              <button type="button" onClick={() => set({ sectionIds: [], slugs: [] })} className="text-xs text-black/60 underline dark:text-white/60">
                Șterge toată alegerea
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
