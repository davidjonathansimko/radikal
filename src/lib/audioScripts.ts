'use client';

// Textele pentru voce salvate de admin (tabelul `audio_scripts`): pe articol si pe limba, cu regulile de inlocuire.

import { getSupabaseClient } from '@/lib/supabase';
import type { GlossaryRule } from '@/lib/voiceScript';

export interface AudioScript {
  language: string;
  script: string;
  glossary: GlossaryRule[];
}

const cleanRules = (v: unknown): GlossaryRule[] =>
  Array.isArray(v)
    ? v
        .filter((r): r is GlossaryRule => Boolean(r) && typeof (r as GlossaryRule).from === 'string' && typeof (r as GlossaryRule).to === 'string')
        .map((r) => ({ from: r.from, to: r.to }))
    : [];

/** Textele salvate pentru un articol (gol daca tabelul nu exista inca: functia merge si fara el). */
export async function loadScripts(slug: string): Promise<{ scripts: Record<string, AudioScript>; missingTable: boolean }> {
  try {
    const { data, error } = await getSupabaseClient().from('audio_scripts').select('language, script, glossary').eq('slug', slug);
    if (error) return { scripts: {}, missingTable: /does not exist|schema cache|Could not find/i.test(error.message) };
    const scripts: Record<string, AudioScript> = {};
    for (const r of (data ?? []) as { language: string; script: string; glossary: unknown }[]) {
      scripts[r.language] = { language: r.language, script: r.script ?? '', glossary: cleanRules(r.glossary) };
    }
    return { scripts, missingTable: false };
  } catch {
    return { scripts: {}, missingTable: false };
  }
}

export async function saveScript(slug: string, s: AudioScript): Promise<string | null> {
  const { error } = await getSupabaseClient()
    .from('audio_scripts')
    .upsert({ slug, language: s.language, script: s.script, glossary: s.glossary, updated_at: new Date().toISOString() }, { onConflict: 'slug,language' });
  return error ? error.message : null;
}

export async function deleteScript(slug: string, language: string): Promise<string | null> {
  const { error } = await getSupabaseClient().from('audio_scripts').delete().eq('slug', slug).eq('language', language);
  return error ? error.message : null;
}
