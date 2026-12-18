// Text pregatit pentru vocea sintetica: ce se scrie intr-un fel se rosteste altfel.

const RANGE_WORD: Record<string, string> = { de: 'bis', en: 'to', ro: 'la', ru: 'по' };

/** Pauze puse de tine in textul pentru voce: `[pauză]` si `[pauză lungă]` (nu apar niciodata pe site). */
export const PAUSE_SHORT_TAG = '[pauză]';
export const PAUSE_LONG_TAG = '[pauză lungă]';
export const PAUSE_SHORT_MS = 700;
export const PAUSE_LONG_MS = 1400;

/** Pauza cu durata aleasa de tine: `[pauză 2s]`, `[pauză 1,5 s]`. Intre 0,2 si 10 secunde. */
export const PAUSE_MIN_S = 0.2;
export const PAUSE_MAX_S = 10;

const PAUSE_MARK_SOURCE = String.raw`\[\s*(?:pauz[aă]|pause|pausa)(?:\s+(?:(lung[aă]|long|lang|lange)|(\d+(?:[.,]\d+)?)\s*(?:s|sec|secunde?|seconds?|sek)?))?\s*\]`;

/** O regula noua la fiecare folosire (regex-urile globale tin minte pozitia). Grupa 1 = „lungă", grupa 2 = secunde. */
export const pauseMarkRegex = () => new RegExp(PAUSE_MARK_SOURCE, 'gi');

/** Durata in milisecunde a unui marcaj gasit cu `pauseMarkRegex` (grupele 1 si 2). */
export function pauseMsFromMatch(long: string | undefined, seconds: string | undefined): number {
  if (seconds) {
    const s = Math.min(PAUSE_MAX_S, Math.max(PAUSE_MIN_S, parseFloat(seconds.replace(',', '.')) || 0));
    return Math.round(s * 1000);
  }
  return long ? PAUSE_LONG_MS : PAUSE_SHORT_MS;
}

/** Marcajul pentru o pauza de `seconds` secunde. */
export function pauseTag(seconds: number): string {
  const s = Math.min(PAUSE_MAX_S, Math.max(PAUSE_MIN_S, seconds));
  return `[pauză ${String(Math.round(s * 10) / 10).replace('.', ',')}s]`;
}

/** Scoate marcajele de pauza (de pilda cand vocea se cere dintr-o singura bucata, fara pauze reale). */
export function stripPauseMarkers(text: string): string {
  return text.replace(pauseMarkRegex(), ' ').replace(/[ \t]{2,}/g, ' ');
}

/**
 * „Capitolul 12, versetele 1 - 3" se citea „unu minus trei". Intre doua numere scurte, cratima
 * devine „la" (ro), „bis" (de), „to" (en), „по" (ru). Datele (2020-11-01) raman neatinse.
 *
 * O cratima / linie intre cuvinte („Acesta este - acela") se citea „minus": acum devine o mica pauza (virgula).
 * Cratima de la inceputul unui rand (liniuta de lista) dispare.
 */
export function speechText(text: string, language: string): string {
  const word = RANGE_WORD[language] ?? RANGE_WORD.de;
  return text
    .replace(/(?<![\d\-\u2013\u2014\u2212])(\d{1,4})\s*[-\u2010-\u2015\u2212]\s*(\d{1,4})(?![\d\-\u2013\u2014\u2212])/g, `$1 ${word} $2`)
    .replace(/(^|\n)[ \t]*[-\u2010-\u2015\u2212\u2022*][ \t]+/g, '$1')
    .replace(/[ \t]+[-\u2010-\u2015\u2212]+[ \t]+/g, ', ')
    .replace(/([.!?\u2026:;,])[ \t]*,[ \t]*/g, '$1 ');
}
