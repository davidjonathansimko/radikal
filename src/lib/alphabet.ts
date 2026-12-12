// Alfabetul „val" din Launcher: ce litere avem, cu ce litera incepe un titlu si unde sarim cand litera nu are texte.

const LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const CYRILLIC = 'А Б В Г Д Е Ж З И К Л М Н О П Р С Т У Ф Х Ц Ч Ш Щ Э Ю Я'.split(' ');

export const OTHER_LETTER = '#';

/** Literele de pe panglica: A-Z (sau alfabetul rus) si „#" pentru restul. */
export function alphabetFor(lang: string): string[] {
  return [...(lang === 'ru' ? CYRILLIC : LATIN), OTHER_LETTER];
}

/** Litera de sub care sta un titlu: fara diacritice (Ă, Ș, Ä devin A, S, A), altfel „#". */
export function letterOf(title: string, lang: string): string {
  const first = title.trim().charAt(0);
  if (!first) return OTHER_LETTER;
  const plain = first.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase();
  return alphabetFor(lang).includes(plain) ? plain : OTHER_LETTER;
}

/** Cea mai apropiata litera care are texte; la egalitate, cea de mai departe in alfabet. */
export function nearestLetter(index: number, letters: string[], available: Set<string>): string | null {
  for (let d = 0; d < letters.length; d++) {
    const next = letters[index + d];
    if (next !== undefined && available.has(next)) return next;
    const prev = letters[index - d];
    if (prev !== undefined && available.has(prev)) return prev;
  }
  return null;
}
