// Imaginile de fundal ale stilurilor Launcher 04-06: fisiere din public/ (1.jpg ... 29.jpg), alese dupa tema.

export type LauncherStyleKey = 'hero' | 'vertical' | 'wallpaper';
export type LauncherTone = 'dark' | 'light';

const AUTO: Record<LauncherStyleKey, Record<'dark' | 'light', number>> = {
  hero: { dark: 4, light: 14 },
  vertical: { dark: 27, light: 21 },
  wallpaper: { dark: 10, light: 2 },
};

/** Imaginile deschise la culoare: pe ele textul e negru, pe celelalte alb. */
const LIGHT_IMAGES = new Set([2, 3, 8, 9, 14, 21, 22, 25, 26, 28, 29]);

/** Imaginea (si culoarea textului potrivita) pentru un stil; `chosen` = alegerea din admin (0 = automat). */
export function launcherImage(style: LauncherStyleKey, theme: 'dark' | 'light', chosen: number): { src: string; tone: LauncherTone } {
  const n = Number.isInteger(chosen) && chosen >= 1 && chosen <= 29 ? chosen : AUTO[style][theme];
  return { src: `/${n}.jpg`, tone: LIGHT_IMAGES.has(n) ? 'light' : 'dark' };
}

/** „Offenbarung 3:16" -> carte „Offenbarung" si numere „3:16". Fara numere, tot textul e „carte". */
export function splitReference(reference: string): { book: string; nums: string } {
  const m = /^(.*?)\s*(\d+\s*[:,.]\s*\d[\d\s,.\-–]*)$/.exec(reference.trim());
  return m && m[1] ? { book: m[1], nums: m[2].replace(/\s+/g, '') } : { book: reference.trim(), nums: '' };
}

export const LOCALES: Record<string, string> = { de: 'de-DE', en: 'en-GB', ro: 'ro-RO', ru: 'ru-RU' };
