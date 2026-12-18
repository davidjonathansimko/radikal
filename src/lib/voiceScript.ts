// Textul pentru voce: ce se citeste, pe limbi, pe care il poti prelucra inainte de „Generează audio".
// Functii pure (fara retea), ca sa se poata testa.

import { pauseMarkRegex } from '@/lib/speechText';

export interface GlossaryRule {
  from: string;
  to: string;
}

/** Textul unui articol, gata de citit: fara HTML / markdown, dar cu paragrafele (randurile goale) pastrate. */
export function scriptFromContent(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`~]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t\f\r]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Fara marcajele de pauza: asa se trimite la DeepL (nu are ce face cu ele). */
export function withoutPauseMarks(text: string): string {
  return text.replace(pauseMarkRegex(), ' ').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n');
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Prima litera ramane mare daca era mare in text („Stefan" -> „Stephen"; „stefan" -> „stephen"). */
function matchCase(found: string, replacement: string): string {
  if (!found || !replacement) return replacement;
  const first = found[0];
  const upper = first !== first.toLowerCase() && first === first.toUpperCase();
  if (upper) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

/** Inlocuieste un cuvant intreg (nu si bucati din alte cuvinte), indiferent de litere mari / mici. Intoarce si cate au fost. */
export function replaceWord(text: string, from: string, to: string): { text: string; count: number } {
  const word = from.trim();
  if (!word) return { text, count: 0 };
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(word)}(?![\\p{L}\\p{N}])`, 'giu');
  let count = 0;
  const out = text.replace(re, (m) => {
    count++;
    return matchCase(m, to.trim());
  });
  return { text: out, count };
}

export function applyGlossary(text: string, rules: GlossaryRule[]): { text: string; count: number } {
  let out = text;
  let count = 0;
  for (const r of rules) {
    if (!r.from.trim() || !r.to.trim()) continue;
    const res = replaceWord(out, r.from, r.to);
    out = res.text;
    count += res.count;
  }
  return { text: out, count };
}

/** Cate pauze puse de tine sunt in text. */
export function countPauseMarks(text: string): number {
  return (text.match(pauseMarkRegex()) ?? []).length;
}

/** Textul cu un marcaj inserat la pozitia cursorului (cu un spatiu in jur, ca sa nu se lipeasca de cuvinte). */
export function insertAt(text: string, pos: number, snippet: string): { text: string; caret: number } {
  const before = text.slice(0, pos);
  const after = text.slice(pos);
  const left = before && !/\s$/.test(before) ? ' ' : '';
  const right = after && !/^\s/.test(after) ? ' ' : '';
  const insert = `${left}${snippet}${right}`;
  return { text: before + insert + after, caret: before.length + insert.length };
}
