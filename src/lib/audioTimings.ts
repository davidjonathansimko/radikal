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
// Virgula, „:" si „;" taie fragmentul (daca mai urmeaza cel putin un cuvant in propozitie) cand vocea nu poate primi pauze explicite:
// atunci pauza e liniste reala si exacta. Cu Chirp, propozitia ramane INTREAGA (intonatie continua) si pauzele se cer prin marcaj.
const CLAUSE_WORDS = 1;
const SEMI_WORDS = 1;
const DASH_WORDS = 8;
const MAX_WORDS = 34;
const MAX_SENTENCE_WORDS = 60;
export const COMMA_PAUSE_MS = PAUSE.comma;

/** Textul unei unitati, asa cum se trimite la voce (cu o virgula daca s-a oprit in mijlocul propozitiei). */
export const unitSpeechInput = (u: Pick<Unit, 'text' | 'openEnd'>): string => (u.openEnd ? `${u.text.replace(/[\s,]+$/, '')},` : u.text);

const COMMA_GAP = new RegExp(String.raw`([,;:][${Q}]*)\s+`, 'g');

/** Virgulele / „:” / „;” din interiorul textului (cele urmate de un cuvant): cate pauze trebuie sa auda cititorul. */
export const countCommaPauses = (text: string): number => (text.match(COMMA_GAP) || []).length;

/** Textul pentru vocile Chirp: dupa fiecare virgula, „:” si „;” se cere explicit o pauza scurta. */
export const withCommaPauses = (text: string): string => text.replace(COMMA_GAP, '$1 [pause short] ');

/** Clauzele unei propozitii, taiate dupa virgula / „:” / „;” (fiecare pastreaza semnul). */
export const splitClauses = (text: string): string[] => text.split(new RegExp(String.raw`(?<=[,;:][${Q}]*)\s+`)).filter(Boolean);

// Marcajele puse de tine (`[pauză]`, `[pauză lungă]`) devin jetoane speciale, care nu sunt cuvinte.
// Jetonul poarta si durata: `\u0001P<milisecunde>`.
const MARK = '\u0001P';

export interface SplitOptions {
  /** true (implicit): si virgula taie fragmentul. false: doar sfarsitul propozitiei (pentru vocile care primesc pauze prin marcaj). */
  clauses?: boolean;
}

/**
 * Modul „original Google”: textul ajunge la voce aproape neatins. Se taie DOAR la pauzele scrise de tine (`[pauză]`) si, daca textul
 * depaseste limita Google, la un sfarsit de propozitie. Nicio pauza adaugata la virgula / punct, niciun reglaj de ritm.
 */
export function splitOriginal(text: string, maxBytes = 4000): { units: Unit[]; words: string[] } {
  const marked = text.replace(pauseMarkRegex(), (_m, long: string | undefined, secs: string | undefined) => ` ${MARK}${pauseMsFromMatch(long, secs)} `);
  const paragraphs = marked
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const size = (s: string) => {
    let n = 0;
    for (let i = 0; i < s.length; i++) n += s.charCodeAt(i) < 0x80 ? 1 : s.charCodeAt(i) < 0x800 ? 2 : 3;
    return n;
  };

  const units: Unit[] = [];
  const all: string[] = [];
  let cur: string[] = [];
  let curText = '';
  const flush = (pauseMs: number) => {
    if (!cur.length) return;
    units.push({ text: curText.trim(), first: all.length - cur.length, words: cur, pauseMs });
    cur = [];
    curText = '';
  };

  for (const para of paragraphs) {
    if (cur.length) curText += '\n\n'; // paragraful nou ramane in acelasi text: vocea face singura pauza de paragraf
    const tokens = para.split(' ');
    tokens.forEach((tok, i) => {
      if (tok.startsWith(MARK)) {
        const ms = Number(tok.slice(MARK.length)) || 0;
        if (cur.length) flush(ms);
        else if (units.length) units[units.length - 1].pauseMs += ms;
        return;
      }
      all.push(tok);
      cur.push(tok);
      curText += (curText && !curText.endsWith('\n\n') ? ' ' : '') + tok;
      const bytes = size(curText);
      if ((bytes >= maxBytes && isSentenceEnd(tok, tokens[i + 1])) || bytes >= maxBytes + 700) flush(600);
    });
  }
  flush(PAUSE.paragraph);
  return { units, words: all };
}

export function splitUnits(text: string, options: SplitOptions = {}): { units: Unit[]; words: string[] } {
  const clauses = options.clauses !== false;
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
      const clause = clauses
        ? (PLAIN_COMMA.test(tok) && cur.length >= CLAUSE_WORDS && wordsLeftInSentence(i + 1) >= 1) ||
          (SEMI.test(tok) && cur.length >= SEMI_WORDS && wordsLeftInSentence(i + 1) >= 1) ||
          (DASH_TOKEN.test(tok) && cur.length >= DASH_WORDS)
        : // propozitie intreaga: se taie la virgula doar cand e neobisnuit de lunga
          PLAIN_COMMA.test(tok) && cur.length >= MAX_WORDS && wordsLeftInSentence(i + 1) >= 1;
      const boundary = isSentenceEnd(tok, tokens[i + 1]) || clause;
      if (isLast) flush(true);
      else if (boundary || cur.length >= (clauses ? MAX_WORDS : MAX_SENTENCE_WORDS)) flush(false);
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

/** Numarul de silabe al unui text, ca sa se compare ritmul fragmentelor (numerele se rostesc lung: „53” = dreiundfünfzig). */
function numberSyllables(digits: string): number {
  if (digits.length > 4) return digits.length;
  const n = parseInt(digits, 10);
  if (n === 7) return 2;
  if (n < 13) return 1;
  if (n < 20) return 2;
  if (n < 100) return n % 10 === 0 ? 2 : n % 10 === 7 ? 5 : 4;
  if (n < 1000) return 3 + (n % 100 ? numberSyllables(String(n % 100)) : 0);
  return 5;
}

export function syllablesOf(words: string[]): number {
  let n = 0;
  for (const w of words) {
    if (DASH_TOKEN.test(w)) continue;
    n += (w.match(/[aeiouy\u0103\u00E2\u00EE\u00E4\u00F6\u00FC\u00E9\u00E8\u00EA\u00E0\u0430\u0435\u0451\u0438\u043E\u0443\u044B\u044D\u044E\u044F]+/gi) || []).length;
    for (const d of w.match(/\d+/g) || []) n += numberSyllables(d);
  }
  return n;
}

/** Serii de cadre (10 ms) de liniste din interiorul clipului, de cel putin `minMs`: [prima, ultima + 1]. */
function silentRuns(env: number[], minMs: number): Array<[number, number]> {
  const sorted = [...env].sort((a, b) => a - b);
  const thr = Math.max((sorted[Math.floor(sorted.length * 0.95)] || 1) * 0.06, 40);
  const runs: Array<[number, number]> = [];
  let f = 0;
  while (f < env.length) {
    if (env[f] > thr) {
      f++;
      continue;
    }
    let g = f;
    while (g < env.length && env[g] <= thr) g++;
    if ((g - f) * 10 >= minMs && f > 0 && g < env.length) runs.push([f, g]);
    f = g;
  }
  return runs;
}

/** Cate pauze (liniste de cel putin `minMs`) se aud in interiorul clipului. */
export const pausesIn = (clip: Clip, minMs = 260): number => silentRuns(clip.env, minMs).length;

/** Durata vorbirii propriu-zise, fara pauzele lungi dintre cuvinte (pentru ritmul de vorbire). */
function speechSeconds(clip: Clip): number {
  const paused = silentRuns(clip.env, 150).reduce((a, [f, g]) => a + (g - f), 0);
  return Math.max(0.05, (clip.env.length - paused) / 100);
}

/** Pauzele interne mai lungi de `maxMs` se scurteaza la `maxMs` (se scoate tacerea din mijloc): pauza cerute vocii iese uneori de 500 ms. */
export function capPauses(clip: Clip, maxMs: number): Clip {
  const runs = silentRuns(clip.env, maxMs + 20);
  if (!runs.length) return clip;
  const keep = Math.round(maxMs / 10);
  const half = Math.floor(keep / 2);
  const parts: Int16Array[] = [];
  let from = 0;
  for (const [f, g] of runs) {
    parts.push(clip.pcm.subarray(from * FRAME, (f + half) * FRAME));
    from = g - (keep - half);
  }
  parts.push(clip.pcm.subarray(from * FRAME));
  const out = new Int16Array(parts.reduce((a, p) => a + p.length, 0));
  let p = 0;
  for (const part of parts) {
    out.set(part, p);
    p += part.length;
  }
  return clipFromPcm(out);
}

// Vocea citeste uneori o propozitie mult mai repede decat celelalte (pana la +25%). Dupa sinteza, fragmentele PREA REPEZI se incetinesc
// (fara schimbarea inaltimii vocii) pana la ritmul median al textului. Fragmentele lente NU se grabesc niciodata: o propozitie rostita
// solemn si rar e naturala, iar grabita ar suna ca si cum vocea „fuge".
const TEMPO_DEAD_ZONE = 0.05;
const TEMPO_MAX_FACTOR = 1.3;
export const MAX_INNER_PAUSE_MS = 340;

export function levelTempo(units: Unit[], clips: Clip[]): Clip[] {
  const rates = units.map((u, i) => {
    const syl = syllablesOf(u.words);
    return { syl, rate: syl / speechSeconds(clips[i]) };
  });
  const solid = rates.filter((r) => r.syl >= 6).map((r) => r.rate).sort((a, b) => a - b);
  const target = solid.length >= 3 ? solid[Math.floor(solid.length / 2)] : 0;
  return clips.map((clip, i) => {
    let out = clip;
    if (target && rates[i].syl >= 4) {
      const factor = Math.min(TEMPO_MAX_FACTOR, rates[i].rate / target);
      if (factor > 1 + TEMPO_DEAD_ZONE) out = clipFromPcm(timeStretch(clip.pcm, factor));
    }
    return capPauses(out, MAX_INNER_PAUSE_MS);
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
