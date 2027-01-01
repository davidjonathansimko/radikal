// Audio pregenerat cu momentele EXACTE ale cuvintelor.
//
// Textul se taie in propozitii scurte (la virgula, punct etc.), fiecare se transforma separat in voce
// (PCM), iar fisierul final se asambleaza aici. Asa stim la milisecunda cand incepe si cand se termina
// fiecare propozitie scurta; in interiorul ei cuvintele se aseaza dupa greutate si se „lipesc" de
// micile pauze reale din semnal. Rezultatul se salveaza langa mp3, ca fisier .json.

import { Mp3Encoder } from '@breezystack/lamejs';
import { pauseMarkRegex, pauseMsFromMatch } from '@/lib/speechText';
import { timeStretch } from '@/lib/timeStretch';

export const SAMPLE_RATE = 24000;
// Fisierul MP3 fara antet LAME porneste cu ~1105 de esantioane de „liniste” la redare.
const ENCODER_DELAY_S = 1105 / SAMPLE_RATE;
const FRAME = SAMPLE_RATE / 100; // 10 ms

export interface Unit {
  text: string;
  /** Indicele global al primului cuvant */
  first: number;
  words: string[];
  /** Pauza (ms) care urmeaza dupa unitate */
  pauseMs: number;
  /** Unitatea s-a oprit in mijlocul unei propozitii (pauza pusa de tine): vocea o citeste ca pe o virgula, nu ca pe un sfarsit. */
  openEnd?: boolean;
}

export interface AudioTimings {
  v: 1;
  duration: number;
  words: string[];
  /** Secunda la care incepe fiecare cuvant */
  times: number[];
}

// ---------------------------------------------------------------------
// 1) Taierea textului
// ---------------------------------------------------------------------
// Semnele care pot veni dupa punctuatie: ghilimele de inchidere (si cele germane “ ’ « ›), paranteze.
const Q = String.raw`"\u00BB\u00AB\u201C\u201D\u2018\u2019\u203A\u2039')\]`;
const END = new RegExp(String.raw`[.!?\u2026][${Q}]*$`);
const SEMI = new RegExp(String.raw`[:;][${Q}]*$`);
const COMMA = new RegExp(String.raw`[,\u2014\u2013][${Q}]*$`);
const PLAIN_COMMA = new RegExp(String.raw`,[${Q}]*$`);
const TRAILING_QUOTES = new RegExp(String.raw`[${Q}]+$`);
// O liniuta singura intre cuvinte („este - acela") e o mica pauza, nu un cuvant.
const DASH_TOKEN = /^[-\u2010-\u2015\u2212]+$/;

// Abrevieri dupa care punctul NU inchide propozitia („Dr. Müller", „vgl. Joh. 3,16", „z. B. die Heilung", „am 3. Juni").
const ABBREVIATION = /^(?:dr|prof|nr|mr|mrs|ms|st|hl|vgl|ca|bzw|sog|evtl|ggf|inkl|bzgl)\.$/i;
const MONTH = /^(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)/i;
const SINGLE_LETTER = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u0102\u0103\u0218\u0219\u021A\u021B\u0410-\u044F]\.$/;
const LOWER_OR_DIGIT = /^[a-z\u00DF-\u00F6\u00F8-\u00FF\u0103\u0219\u021B\u0430-\u044F\d]/;

/** Punctul (!, ?, …) de la capatul cuvantului inchide propozitia? `next` = cuvantul urmator (daca exista). */
function isSentenceEnd(tok: string, next?: string): boolean {
  if (!END.test(tok)) return false;
  const core = tok.replace(TRAILING_QUOTES, '');
  if (!core.endsWith('.') || core.endsWith('...')) return true;
  if (core !== tok) return true; // „…vorbi.“ — punctul inchide si citatul
  if (next === undefined || next.startsWith(MARK)) return true;
  if (SINGLE_LETTER.test(core) || ABBREVIATION.test(core)) return false;
  if (LOWER_OR_DIGIT.test(next)) return false;
  if (/^\d{1,3}\.$/.test(core) && MONTH.test(next)) return false;
  return true;
}

// Pauzele dintre propozitii (ms), care se adauga dupa cele ~50-100 ms de stingere lasate la capatul fragmentului. Un paragraf nou (rand gol) are cea mai lunga pauza.
// Fiecare virgula, „:" si „;" taie fragmentul, deci au pauze reale si exacte (nu depind de cum se nimereste vocea).
const PAUSE = { paragraph: 1150, ellipsis: 850, exclaim: 760, end: 700, semi: 460, comma: 320, none: 120 };

function pauseFor(lastWord: string, paragraphEnd: boolean): number {
  if (paragraphEnd) return PAUSE.paragraph;
  if (new RegExp(String.raw`(?:\u2026|\.\.\.)[${Q}]*$`).test(lastWord)) return PAUSE.ellipsis;
  if (new RegExp(String.raw`[!?][${Q}]*$`).test(lastWord)) return PAUSE.exclaim;
  if (END.test(lastWord)) return PAUSE.end;
  if (SEMI.test(lastWord)) return PAUSE.semi;
  if (COMMA.test(lastWord) || DASH_TOKEN.test(lastWord)) return PAUSE.comma;
  return PAUSE.none;
}

const MIN_WORDS = 3;
// Virgula, „:" si „;" taie MEREU fragmentul (daca mai urmeaza cel putin un cuvant in propozitie): o virgula rostita in aceeasi cerere cu restul
// propozitiei o face vocea cand are chef (uneori 350 ms, uneori deloc). Taiata, pauza e reala, iar ritmul fragmentelor se egalizeaza dupa (levelTempo).
const CLAUSE_WORDS = 1;
const SEMI_WORDS = 1;
const DASH_WORDS = 8;
const MAX_WORDS = 34;

/** Textul unei unitati, asa cum se trimite la voce (cu o virgula daca s-a oprit in mijlocul propozitiei). */
export const unitSpeechInput = (u: Pick<Unit, 'text' | 'openEnd'>): string => (u.openEnd ? `${u.text.replace(/[\s,]+$/, '')},` : u.text);

// Marcajele puse de tine (`[pauză]`, `[pauză lungă]`) devin jetoane speciale, care nu sunt cuvinte.
// Jetonul poarta si durata: `\u0001P<milisecunde>`.
const MARK = '\u0001P';

export function splitUnits(text: string, _minWords = MIN_WORDS): { units: Unit[]; words: string[] } {
  const marked = text.replace(pauseMarkRegex(), (_m, long: string | undefined, secs: string | undefined) => ` ${MARK}${pauseMsFromMatch(long, secs)} `);
  const paragraphs = marked
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const units: Unit[] = [];
  const all: string[] = [];

  for (const para of paragraphs) {
    const tokens = para.split(' ');
    let cur: string[] = [];
    const flush = (paragraphEnd: boolean) => {
      if (!cur.length) return;
      units.push({
        text: cur.join(' '),
        first: all.length - cur.length,
        words: cur,
        pauseMs: pauseFor(cur[cur.length - 1], paragraphEnd),
      });
      cur = [];
    };
    // Cate cuvinte mai urmeaza pana la sfarsitul propozitiei (sau pana la o pauza pusa de tine).
    const wordsLeftInSentence = (from: number): number => {
      let n = 0;
      for (let j = from; j < tokens.length; j++) {
        if (tokens[j].startsWith(MARK)) break;
        n++;
        if (isSentenceEnd(tokens[j], tokens[j + 1])) break;
      }
      return n;
    };
    tokens.forEach((tok, i) => {
      const isLast = i === tokens.length - 1;
      if (tok.startsWith(MARK)) {
        // Pauza ceruta se adauga dupa propozitia de dinainte.
        const hadOpen = cur.length > 0 && !isSentenceEnd(cur[cur.length - 1], tok);
        flush(false);
        const last = units[units.length - 1];
        if (last) {
          last.pauseMs += Number(tok.slice(MARK.length)) || 0;
          if (hadOpen && !SEMI.test(last.words[last.words.length - 1]) && !COMMA.test(last.words[last.words.length - 1])) last.openEnd = true;
        }
        return;
      }
      all.push(tok);
      cur.push(tok);
      const clause =
        (PLAIN_COMMA.test(tok) && cur.length >= CLAUSE_WORDS && wordsLeftInSentence(i + 1) >= 1) ||
        (SEMI.test(tok) && cur.length >= SEMI_WORDS && wordsLeftInSentence(i + 1) >= 1) ||
        (DASH_TOKEN.test(tok) && cur.length >= DASH_WORDS);
      const boundary = isSentenceEnd(tok, tokens[i + 1]) || clause;
      if (isLast) flush(true);
      else if (boundary || cur.length >= MAX_WORDS) flush(false);
    });
  }
  return { units, words: all };
}

// ---------------------------------------------------------------------
// 2) PCM: citire WAV, taierea linistii
// ---------------------------------------------------------------------
export function pcmFromWav(buf: Buffer): Int16Array {
  let offset = 0;
  if (buf.length > 44 && buf.toString('ascii', 0, 4) === 'RIFF') {
    let p = 12;
    offset = 44;
    while (p + 8 <= buf.length) {
      const id = buf.toString('ascii', p, p + 4);
      const size = buf.readUInt32LE(p + 4);
      if (id === 'data') {
        offset = p + 8;
        break;
      }
      p += 8 + size;
    }
  }
  const bytes = buf.length - offset;
  const out = new Int16Array(Math.floor(bytes / 2));
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(offset + i * 2);
  return out;
}

function frameRms(pcm: Int16Array): number[] {
  const n = Math.ceil(pcm.length / FRAME);
  const env: number[] = new Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    const a = f * FRAME;
    const b = Math.min(pcm.length, a + FRAME);
    for (let i = a; i < b; i++) s += pcm[i] * pcm[i];
    env[f] = Math.sqrt(s / Math.max(1, b - a));
  }
  return env;
}

export interface Clip {
  pcm: Int16Array;
  /** Energia pe cadre de 10 ms, dupa taiere */
  env: number[];
}

/**
 * Taie linistea de la inceput si de la sfarsit. Respiratiile si „oftatul" de la capete (zgomot slab, dupa ultimul cuvant)
 * se taie si ele: se pastreaza doar putin din stingerea naturala a ultimului sunet.
 */
export function trimClip(pcm: Int16Array): Clip {
  const env = frameRms(pcm);
  const sorted = [...env].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
  const weak = Math.max(p95 * 0.05, 60);
  const strong = Math.max(p95 * 0.12, 120);
  let a = env.findIndex((e) => e > weak);
  let b = env.length - 1;
  while (b > 0 && env[b] <= weak) b--;
  if (a < 0) return { pcm, env };
  // Inceputul: de la primul sunet clar (inspiratia slaba de dinainte nu intra), cu 30 ms de rasuflare.
  const firstStrong = env.findIndex((e) => e > strong);
  if (firstStrong > a) a = Math.max(a, firstStrong - 3);
  // Sfarsitul: ultimul sunet clar + cel mult 80 ms de stingere.
  let lastStrong = env.length - 1;
  while (lastStrong > 0 && env[lastStrong] <= strong) lastStrong--;
  if (lastStrong < b) b = Math.min(b, lastStrong + 8);
  a = Math.max(0, a - 1);
  b = Math.min(env.length - 1, b + 1);
  const trimmed = pcm.slice(a * FRAME, Math.min(pcm.length, (b + 1) * FRAME));
  const out = new Int16Array(trimmed);
  // intrare scurta si iesire mai lunga, ca sa nu pocneasca la lipire si sa nu ramana „suflu" la capat
  const fadeIn = Math.min(Math.floor(SAMPLE_RATE * 0.01), Math.floor(out.length / 4));
  const fadeOut = Math.min(Math.floor(SAMPLE_RATE * 0.035), Math.floor(out.length / 3));
  for (let i = 0; i < fadeIn; i++) out[i] = Math.round(out[i] * (i / fadeIn));
  for (let i = 0; i < fadeOut; i++) out[out.length - 1 - i] = Math.round(out[out.length - 1 - i] * (i / fadeOut));
  return { pcm: out, env: env.slice(a, b + 1) };
}

export function clipFromPcm(pcm: Int16Array): Clip {
  return { pcm, env: frameRms(pcm) };
}

/** Silabe (aproximativ: grupuri de vocale; un numar ~2) — doar pentru a compara ritmul fragmentelor intre ele. */
export function syllablesOf(words: string[]): number {
  let n = 0;
  for (const w of words) {
    if (DASH_TOKEN.test(w)) continue;
    n += (w.match(/[aeiouy\u0103\u00E2\u00EE\u00E4\u00F6\u00FC\u00E9\u00E8\u00EA\u00E0\u0430\u0435\u0451\u0438\u043E\u0443\u044B\u044D\u044E\u044F]+/gi) || []).length;
    n += (w.match(/\d+/g) || []).length * 2;
  }
  return n;
}

// Vocea citeste fragmentele scurte mult mai repede decat pe cele lungi (pana la +25%), iar sfarsitul unei propozitii „se grabeste".
// Dupa sinteza, fiecare fragment se aduce (fara schimbarea inaltimii vocii) la ritmul median al textului.
const TEMPO_DEAD_ZONE = 0.05;
const TEMPO_MIN_FACTOR = 0.85;
const TEMPO_MAX_FACTOR = 1.3;

export function levelTempo(units: Unit[], clips: Clip[]): Clip[] {
  const rates = units.map((u, i) => {
    const syl = syllablesOf(u.words);
    return { syl, rate: syl / Math.max(clips[i].pcm.length / SAMPLE_RATE, 0.05) };
  });
  const solid = rates.filter((r) => r.syl >= 6).map((r) => r.rate).sort((a, b) => a - b);
  if (solid.length < 3) return clips;
  const target = solid[Math.floor(solid.length / 2)];
  return clips.map((clip, i) => {
    if (rates[i].syl < 4) return clip;
    const factor = Math.min(TEMPO_MAX_FACTOR, Math.max(TEMPO_MIN_FACTOR, rates[i].rate / target));
    if (Math.abs(factor - 1) < TEMPO_DEAD_ZONE) return clip;
    return clipFromPcm(timeStretch(clip.pcm, factor));
  });
}

// ---------------------------------------------------------------------
// 3) Momentele cuvintelor in interiorul unei unitati
// ---------------------------------------------------------------------
function weightOf(word: string): number {
  const bare = word.replace(/[^A-Za-z0-9\u0103\u00E2\u00EE\u0219\u021B\u0102\u00C2\u00CE\u0218\u021A\u00E4\u00F6\u00FC\u00DF\u00C4\u00D6\u00DC\u00E9\u00E8\u00EA\u00E0\u00E7\u0410-\u042F\u0430-\u044F\u0401\u0451]/g, '');
  const syl = (bare.match(/[aeiouy\u0103\u00E2\u00EE\u00E4\u00F6\u00FC\u00E9\u00E8\u00EA\u00E0\u0430\u0435\u0451\u0438\u043E\u0443\u044B\u044D\u044E\u044F]+/gi) || []).length || 1;
  return 1 + syl * 2.2 + Math.max(0, bare.length - syl * 3) * 0.25;
}

/** Secundele (in interiorul clipului, 0 = inceputul vorbirii) la care incepe fiecare cuvant. */
export function placeWords(words: string[], clip: Clip): number[] {
  const env = clip.env;
  const total = Math.max(env.length, 1);
  const weights = words.map(weightOf);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const framePos: number[] = [];
  let acc = 0;
  for (let i = 0; i < words.length; i++) {
    framePos.push((acc / sum) * total);
    acc += weights[i];
  }
  // Doar o pauza adevarata (cel putin 20 ms de aproape-liniste) muta granita: cuvantul urmator incepe cand vorbirea reincepe.
  const sorted = [...env].sort((a, b) => a - b);
  const quiet = (sorted[Math.floor(sorted.length * 0.95)] || 1) * 0.12;
  for (let i = 1; i < words.length; i++) {
    const wordLen = (weights[i - 1] / sum) * total;
    const radius = Math.max(2, Math.min(12, Math.floor(wordLen * 0.4)));
    const c = Math.round(framePos[i]);
    const from = Math.max(1, c - radius);
    const to = Math.min(env.length - 2, c + radius);
    let bestEnd = -1;
    let bestDist = Infinity;
    let f = from;
    while (f <= to) {
      if (env[f] >= quiet) {
        f++;
        continue;
      }
      let g = f;
      while (g <= to + 1 && g < env.length && env[g] < quiet) g++;
      if (g - f >= 2) {
        const dist = Math.abs((f + g) / 2 - c);
        if (dist < bestDist) {
          bestDist = dist;
          bestEnd = g;
        }
      }
      f = g;
    }
    if (bestEnd >= 0 && bestEnd < env.length) framePos[i] = bestEnd;
    if (framePos[i] < framePos[i - 1] + 3) framePos[i] = framePos[i - 1] + 3;
  }
  framePos[0] = 0;
  return framePos.map((f) => f / 100);
}

// ---------------------------------------------------------------------
// 4) Asamblare + MP3
// ---------------------------------------------------------------------
export function assemble(units: Unit[], clips: Clip[]): { pcm: Int16Array; timings: AudioTimings['times']; words: string[] } {
  const times: number[] = [];
  const words: string[] = [];
  const pieces: Int16Array[] = [];
  let cursor = 0; // in esantioane
  units.forEach((u, i) => {
    const clip = clips[i];
    const offsets = placeWords(u.words, clip);
    offsets.forEach((o, k) => {
      times.push(cursor / SAMPLE_RATE + o + ENCODER_DELAY_S);
      words.push(u.words[k]);
    });
    pieces.push(clip.pcm);
    cursor += clip.pcm.length;
    if (i < units.length - 1) {
      const gap = Math.round((u.pauseMs / 1000) * SAMPLE_RATE);
      pieces.push(new Int16Array(gap));
      cursor += gap;
    }
  });
  const pcm = new Int16Array(cursor);
  let p = 0;
  for (const piece of pieces) {
    pcm.set(piece, p);
    p += piece.length;
  }
  return { pcm, timings: times, words };
}

export function encodeMp3(pcm: Int16Array, kbps = 128): Buffer {
  const enc = new Mp3Encoder(1, SAMPLE_RATE, kbps);
  const block = 1152 * 10;
  const out: Uint8Array[] = [];
  const bytes = (c: ArrayBufferView) => new Uint8Array(c.buffer, c.byteOffset, c.byteLength);
  for (let i = 0; i < pcm.length; i += block) {
    const chunk = enc.encodeBuffer(pcm.subarray(i, i + block));
    if (chunk.length) out.push(bytes(chunk));
  }
  const tail = enc.flush();
  if (tail.length) out.push(bytes(tail));
  return Buffer.concat(out);
}

/** Lipeste clipurile (PCM) cu pauzele dintre ele, fara sa mai calculeze momentele cuvintelor. */
export function joinClips(clips: Clip[], pausesMs: number[]): Int16Array {
  const pieces: Int16Array[] = [];
  let total = 0;
  clips.forEach((clip, i) => {
    pieces.push(clip.pcm);
    total += clip.pcm.length;
    if (i < clips.length - 1) {
      const gap = new Int16Array(Math.round(((pausesMs[i] ?? 0) / 1000) * SAMPLE_RATE));
      pieces.push(gap);
      total += gap.length;
    }
  });
  const pcm = new Int16Array(total);
  let p = 0;
  for (const piece of pieces) {
    pcm.set(piece, p);
    p += piece.length;
  }
  return pcm;
}
