// Sinteza fragmentelor (propozitii) una cate una, cu aceeasi conducta pentru orice cale de generare.
//
// Cu vocile Chirp, o propozitie se rosteste INTREAGA intr-o cerere (intonatie continua, fara „bucati lipite”), iar dupa fiecare virgula
// se cere explicit o pauza. Pauzele se VERIFICA pe semnal: daca lipsesc, se reincearca, iar la urma propozitia se rosteste pe clauze
// (cu liniste exacta intre ele). Dupa sinteza se taie linistea, se incetinesc fragmentele prea repezi si se limiteaza pauzele lungi.

import {
  COMMA_PAUSE_MS,
  clipFromPcm,
  countCommaPauses,
  levelTempo,
  pausesIn,
  pcmFromWav,
  splitClauses,
  splitOriginal,
  splitUnits,
  trimClip,
  unitSpeechInput,
  type Clip,
  type Unit,
} from '@/lib/audioTimings';
import { supportsPauseMarkup, synthesizeWav } from '@/lib/googleTts';

const SAMPLE_RATE = 24000;

export interface SynthOptions {
  language: string;
  rate: number;
  apiKey: string;
  voiceName?: string;
  /** Pregatirea textului unui fragment inainte de voce (de pilda speechText). */
  prepare?: (text: string) => string;
  /** Cereri in paralel catre Google (cota pe minut). */
  parallel?: number;
  /**
   * `sentence` (implicit): propozitia intreaga intr-o cerere, cu pauze cerute la virgule. `clauses`: taiata la fiecare virgula, cu liniste exacta intre clauze.
   * `original`: textul la Google aproape neatins (doar pauzele `[pauză]` scrise de tine), fara pauze adaugate si fara egalizare de ritm.
   */
  commas?: CommaMode;
}

export type CommaMode = 'sentence' | 'clauses' | 'original';

const wantsMarkup = (language: string, voiceName: string, commas: CommaMode | undefined) => (commas ?? 'sentence') === 'sentence' && supportsPauseMarkup(language, voiceName);

/** Fragmentele de sintetizat: propozitii intregi pentru Chirp (in modul implicit), clauze (taiate la virgula) altfel; in modul original, doar pauzele tale. */
export function splitForVoice(text: string, language: string, voiceName = '', commas?: CommaMode) {
  if (commas === 'original') return splitOriginal(text);
  return splitUnits(text, { clauses: !wantsMarkup(language, voiceName, commas) });
}

// La reincercare cererea difera putin (Google poate returna acelasi sunet pentru o cerere identica).
const RETRY_RATE = [1, 1.004, 0.996];

async function synthesizeClauses(text: string, opts: SynthOptions): Promise<Clip> {
  const clips: Clip[] = [];
  for (const part of splitClauses(text)) {
    const wav = await synthesizeWav(part, opts.language, opts.rate, opts.apiKey, opts.voiceName ?? '');
    clips.push(trimClip(pcmFromWav(wav)));
  }
  const gap = Math.round((COMMA_PAUSE_MS / 1000) * SAMPLE_RATE);
  const total = clips.reduce((a, c) => a + c.pcm.length, 0) + gap * (clips.length - 1);
  const pcm = new Int16Array(total);
  let p = 0;
  clips.forEach((c, i) => {
    pcm.set(c.pcm, p);
    p += c.pcm.length + (i < clips.length - 1 ? gap : 0);
  });
  return clipFromPcm(pcm);
}

async function synthesizeOne(unit: Unit, opts: SynthOptions): Promise<Clip> {
  const text = unitSpeechInput(unit);
  const prepared = opts.prepare ? opts.prepare(text) : text;
  const voiceName = opts.voiceName ?? '';
  if (!wantsMarkup(opts.language, voiceName, opts.commas)) {
    return trimClip(pcmFromWav(await synthesizeWav(prepared, opts.language, opts.rate, opts.apiKey, voiceName)));
  }
  const expected = countCommaPauses(prepared);
  let last: Clip | null = null;
  for (const factor of RETRY_RATE) {
    const wav = await synthesizeWav(prepared, opts.language, opts.rate * factor, opts.apiKey, voiceName, expected > 0);
    const clip = trimClip(pcmFromWav(wav));
    last = clip;
    // Toate pauzele cerute trebuie sa se auda; altfel reincercam.
    if (expected === 0 || pausesIn(clip) >= expected) return clip;
    if (factor === RETRY_RATE[RETRY_RATE.length - 1]) break;
  }
  // Vocea nu a respectat pauzele nici dupa reincercari: propozitia se rosteste pe clauze, cu liniste exacta intre ele.
  try {
    return await synthesizeClauses(prepared, opts);
  } catch {
    return last as Clip;
  }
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
          raw[i] = await synthesizeOne(units[i], opts);
        } catch (e) {
          failure = `Generarea vocii a eșuat la fragmentul ${i + 1} din ${units.length}: ${e instanceof Error ? e.message : 'eroare'}`;
        }
      }
    }),
  );
  if (failure) throw new Error(failure);
  // Modul original: fara egalizare de ritm si fara limitarea pauzelor — sunetul ramane asa cum il da Google.
  return opts.commas === 'original' ? raw : levelTempo(units, raw);
}
