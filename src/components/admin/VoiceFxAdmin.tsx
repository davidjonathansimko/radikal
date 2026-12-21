'use client';

// Admin: cum se aude vocea (natural sau cu un filtru: telefon 8 kHz / 8 biti, interfon, radio vechi, sala) si unde se aplica:
// peste tot, sau doar la bloguri / marturii / anumite serii / anumite rubrici si capitole.

import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { fetchBlogSeriesConfig, type BlogSeries } from '@/lib/blogSeries';
import { VOICE_FX_MODES, type VoiceFx } from '@/lib/uiSettings';

interface Sec {
  id: string;
  parent_id: string | null;
  name: string;
}

const box = 'rounded-lg border border-black/10 p-2.5 dark:border-white/15';

export default function VoiceFxAdmin({ value, onChange }: { value: VoiceFx; onChange: (v: VoiceFx) => void }) {
  const [sections, setSections] = useState<Sec[]>([]);
  const [series, setSeries] = useState<BlogSeries[]>([]);
  const set = (patch: Partial<VoiceFx>) => onChange({ ...value, ...patch });
  const selected = value.mode !== 'off' && value.scope === 'selected';

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    void (async () => {
      const [sec, cfg] = await Promise.all([
        createClient().from('testimony_sections').select('id, parent_id, name_ro, sort_order').order('sort_order', { ascending: true }),
        fetchBlogSeriesConfig(),
      ]);
      if (!alive) return;
      setSections(((sec.data ?? []) as { id: string; parent_id: string | null; name_ro: string | null }[]).map((r) => ({ id: r.id, parent_id: r.parent_id ?? null, name: r.name_ro || '(fără nume)' })));
      setSeries(cfg.series);
    })();
    return () => {
      alive = false;
    };
  }, [selected]);

  const parentOf = useMemo(() => new Map(sections.map((s) => [s.id, s.parent_id])), [sections]);
  const picked = useMemo(() => new Set(value.sectionIds), [value.sectionIds]);
  const covered = (id: string): boolean => {
    let cur: string | null | undefined = id;
    for (let i = 0; cur && i < 8; i += 1) {
      if (picked.has(cur)) return true;
      cur = parentOf.get(cur);
    }
    return false;
  };
  const toggleSection = (id: string) => set({ sectionIds: picked.has(id) ? value.sectionIds.filter((x) => x !== id) : [...value.sectionIds, id] });
  const toggleSeries = (id: string) => set({ seriesIds: value.seriesIds.includes(id) ? value.seriesIds.filter((x) => x !== id) : [...value.seriesIds, id] });

  const renderSection = (sec: Sec, depth: number): React.ReactNode => {
    const kids = sections.filter((s) => s.parent_id === sec.id);
    const on = covered(sec.id);
    return (
      <div key={sec.id}>
        <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm text-black dark:text-white" style={{ paddingLeft: depth * 16 + 4 }}>
          <input type="checkbox" checked={on} disabled={on && !picked.has(sec.id)} onChange={() => toggleSection(sec.id)} />
          <span data-no-translate className="min-w-0 flex-1 truncate">{sec.name}</span>
        </label>
        {kids.map((k) => renderSection(k, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className={`space-y-2 ${box}`}>
        <p className="text-sm font-semibold text-black dark:text-white">Cum se aude vocea</p>
        {VOICE_FX_MODES.map((m) => (
          <label key={m.id} className="flex cursor-pointer items-start gap-3">
            <input type="radio" name="voice-fx-mode" checked={value.mode === m.id} onChange={() => set({ mode: m.id })} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-black dark:text-white">{m.title}</span>
              <span className="block text-xs text-black/55 dark:text-white/55">{m.text}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-black/55 dark:text-white/55">
          Filtrul se aplică pe telefonul cititorului, nu costă nimic și nu se regenerează audio. Schimbarea se aude de la următoarea piesă pornită. Dacă după ce alegi un filtru nu se mai aude nimic, alege „Natural”.
        </p>
      </div>

      {value.mode !== 'off' && (
        <div className={`space-y-2 ${box}`}>
          <p className="text-sm font-semibold text-black dark:text-white">Unde se aude</p>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="radio" name="voice-fx-scope" checked={value.scope === 'all'} onChange={() => set({ scope: 'all' })} className="mt-1" />
            <span className="text-sm text-black dark:text-white">Peste tot (bloguri, serii și mărturii)</span>
          </label>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="radio" name="voice-fx-scope" checked={value.scope === 'selected'} onChange={() => set({ scope: 'selected' })} className="mt-1" />
            <span className="text-sm text-black dark:text-white">Doar la ce aleg eu</span>
          </label>

          {selected && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-black dark:text-white">
                  <input type="checkbox" checked={value.blogs} onChange={(e) => set({ blogs: e.target.checked })} />
                  Toate blogurile
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-black dark:text-white">
                  <input type="checkbox" checked={value.testimonies} onChange={(e) => set({ testimonies: e.target.checked })} />
                  Toate mărturiile (Zeugnisse)
                </label>
              </div>

              {!value.blogs && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-black/70 dark:text-white/70">Doar aceste serii de bloguri</p>
                  {series.length === 0 ? (
                    <p className="text-xs text-black/50 dark:text-white/50">Nu există serii (sau se încarcă…)</p>
                  ) : (
                    series.map((g) => (
                      <label key={g.id} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm text-black dark:text-white">
                        <input type="checkbox" checked={value.seriesIds.includes(g.id)} onChange={() => toggleSeries(g.id)} />
                        <span data-no-translate className="min-w-0 flex-1 truncate">{g.name}</span>
                      </label>
                    ))
                  )}
                </div>
              )}

              {!value.testimonies && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-black/70 dark:text-white/70">Doar aceste rubrici / capitole de mărturii</p>
                  {sections.length === 0 ? <p className="text-xs text-black/50 dark:text-white/50">Se încarcă…</p> : sections.filter((s) => !s.parent_id).map((s) => renderSection(s, 0))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
