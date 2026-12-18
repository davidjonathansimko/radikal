// Text pregatit pentru vocea sintetica: ce se scrie intr-un fel se rosteste altfel.

const RANGE_WORD: Record<string, string> = { de: 'bis', en: 'to', ro: 'la', ru: 'по' };

/** Pauze puse de tine in textul pentru voce: `[pauză]` si `[pauză lungă]` (nu apar niciodata pe site). */
export const PAUSE_SHORT_TAG = '[pauză]';
export const PAUSE_LONG_TAG = '[pauză lungă]';
export const PAUSE_SHORT_MS = 700;
export const PAUSE_LONG_MS = 1400;

const PAUSE_MARK_SOURCE = String.raw`\[\s*(?:pauz[aă]|pause|pausa)(?:\s+(lung[aă]|long|lang|lange))?\s*\]`;

/** O regula noua la fiecare folosire (regex-urile globale tin minte pozitia). */
export const pauseMarkRegex = () => new RegExp(PAUSE_MARK_SOURCE, 'gi');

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
