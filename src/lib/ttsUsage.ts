// Contor lunar al caracterelor trimise la Google (pe tip de voce), tinut in `site_content`, cheia `tts_usage`. DOAR pe server.
// Este o aproximare (numara textul trimis de aplicatie; Google numara si marcajele SSML), suficienta pentru avertisment.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { TtsUsage, VoiceTier } from '@/lib/ttsVoices';

export const TTS_USAGE_KEY = 'tts_usage';

const pending: Record<VoiceTier, number> = { chirp: 0, studio: 0, neural: 0 };

/** Se cheama la fiecare cerere reusita catre Google. */
export function countTtsChars(tier: VoiceTier, chars: number): void {
  pending[tier] += Math.max(0, Math.round(chars));
}

const thisMonth = () => new Date().toISOString().slice(0, 7);
const empty = (): TtsUsage => ({ month: thisMonth(), chirp: 0, studio: 0, neural: 0 });

export async function readTtsUsage(db: SupabaseClient): Promise<TtsUsage> {
  try {
    const { data } = await db.from('site_content').select('value').eq('key', TTS_USAGE_KEY).maybeSingle();
    const v = data?.value as Partial<TtsUsage> | undefined;
    if (v && v.month === thisMonth()) return { month: v.month, chirp: Number(v.chirp) || 0, studio: Number(v.studio) || 0, neural: Number(v.neural) || 0 };
  } catch {
    /* tabelul poate lipsi */
  }
  return empty();
}

/** Adauga in baza de date ce s-a numarat de la ultima salvare. */
export async function persistTtsUsage(db: SupabaseClient | null): Promise<void> {
  if (!db) return;
  const add = { ...pending };
  if (!add.chirp && !add.studio && !add.neural) return;
  pending.chirp = pending.studio = pending.neural = 0;
  try {
    const cur = await readTtsUsage(db);
    const next: TtsUsage = { month: cur.month, chirp: cur.chirp + add.chirp, studio: cur.studio + add.studio, neural: cur.neural + add.neural };
    await db.from('site_content').upsert({ key: TTS_USAGE_KEY, value: next }, { onConflict: 'key' });
  } catch {
    /* contorul nu trebuie sa strice generarea */
  }
}
