// Sinteza fragmentelor (propozitii / clauze) una cate una, cu aceeasi conducta pentru orice cale de generare:
// fiecare fragment se transforma separat in voce, se taie linistea si se egalizeaza ritmul. Pauzele se adauga dupa, ca liniste exacta.

import { levelTempo, pcmFromWav, trimClip, unitSpeechInput, type Clip, type Unit } from '@/lib/audioTimings';
import { synthesizeWav } from '@/lib/googleTts';

export interface SynthOptions {
  language: string;
  rate: number;
  apiKey: string;
  voiceName?: string;
  /** Pregatirea textului unui fragment inainte de voce (de pilda speechText). */
  prepare?: (text: string) => string;
  /** Cereri in paralel catre Google (cota pe minut). */
  parallel?: number;
}

/** Clipuri PCM, cate unul pe fragment, cu ritmul egalizat. Arunca o eroare care spune la ce fragment s-a oprit. */
export async function synthesizeUnits(units: Unit[], opts: SynthOptions): Promise<Clip[]> {
  const raw: Clip[] = new Array(units.length);
  let next = 0;
  let failure = '';
  await Promise.all(
    Array.from({ length: Math.min(opts.parallel ?? 3, units.length) }, async () => {
      while (!failure) {
        const i = next++;
        if (i >= units.length) return;
        try {
          const input = unitSpeechInput(units[i]);
          const wav = await synthesizeWav(opts.prepare ? opts.prepare(input) : input, opts.language, opts.rate, opts.apiKey, opts.voiceName ?? '');
          raw[i] = trimClip(pcmFromWav(wav));
        } catch (e) {
          failure = `Generarea vocii a eșuat la fragmentul ${i + 1} din ${units.length}: ${e instanceof Error ? e.message : 'eroare'}`;
        }
      }
    }),
  );
  if (failure) throw new Error(failure);
  return levelTempo(units, raw);
}
