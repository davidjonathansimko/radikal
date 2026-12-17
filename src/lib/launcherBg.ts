// Imaginile de fundal ale stilurilor Launcher 04-06: fisiere din public/ (1.jpg ... 29.jpg), alese separat
// pentru fiecare stil si pentru fiecare tema (intunecata / luminoasa).

export type LauncherStyleKey = 'hero' | 'vertical' | 'wallpaper';
export type LauncherTone = 'dark' | 'light';
export type LauncherTheme = 'dark' | 'light';
/** Cheia unei alegeri din admin: `hero-dark`, `hero-light`, `vertical-dark` ... */
export type LauncherBgKey = `${LauncherStyleKey}-${LauncherTheme}`;
export type LauncherBgs = Record<LauncherBgKey, number>;
/** Imagine proprie pentru un stil si o tema: adresa ei si culoarea textului potrivita (`dark` = imagine intunecata, text alb). */
export interface LauncherCustom {
  url: string;
  tone: LauncherTone;
}
export type LauncherCustoms = Record<LauncherBgKey, LauncherCustom>;

export const LAUNCHER_STYLE_KEYS: LauncherStyleKey[] = ['hero', 'vertical', 'wallpaper'];
export const LAUNCHER_BG_KEYS: LauncherBgKey[] = LAUNCHER_STYLE_KEYS.flatMap((s) => (['dark', 'light'] as const).map((t) => `${s}-${t}` as LauncherBgKey));
export const LAUNCHER_BG_COUNT = 29;
export const LAUNCHER_BG_DEFAULTS = Object.fromEntries(LAUNCHER_BG_KEYS.map((k) => [k, 0])) as LauncherBgs;
export const LAUNCHER_CUSTOM_DEFAULTS = Object.fromEntries(
  LAUNCHER_BG_KEYS.map((k) => [k, { url: '', tone: k.endsWith('light') ? 'light' : 'dark' }]),
) as LauncherCustoms;

const AUTO: Record<LauncherStyleKey, Record<LauncherTheme, number>> = {
  hero: { dark: 4, light: 14 },
  vertical: { dark: 27, light: 21 },
  wallpaper: { dark: 10, light: 2 },
};

/** Imaginile deschise la culoare: pe ele textul e negru, pe celelalte alb. */
const LIGHT_IMAGES = new Set([2, 3, 8, 9, 14, 21, 22, 25, 26, 28, 29]);

/** Doar adresele de pe Supabase trec prin optimizatorul de imagini; restul se afiseaza asa cum sunt. */
export function isOptimizableUrl(url: string): boolean {
  return /^https:\/\/[^/]+\.supabase\.co\//.test(url);
}

/**
 * Imaginea (si culoarea textului potrivita) pentru un stil. `custom` = imaginea proprie din admin (are prioritate),
 * `chosen` = una din cele 29 din public (0 = aleasa automat).
 */
export function launcherImage(
  style: LauncherStyleKey,
  theme: LauncherTheme,
  chosen: number | undefined,
  custom?: LauncherCustom,
): { src: string; tone: LauncherTone; optimized: boolean } {
  if (custom?.url) return { src: custom.url, tone: custom.tone === 'light' ? 'light' : 'dark', optimized: isOptimizableUrl(custom.url) };
  const ok = Number.isInteger(chosen) && (chosen as number) >= 1 && (chosen as number) <= LAUNCHER_BG_COUNT;
  const n = ok ? (chosen as number) : AUTO[style][theme];
  return { src: `/${n}.jpg`, tone: LIGHT_IMAGES.has(n) ? 'light' : 'dark', optimized: true };
}

/** „Offenbarung 3:16" -> carte „Offenbarung" si numere „3:16". Fara numere, tot textul e „carte". */
export function splitReference(reference: string): { book: string; nums: string } {
  const m = /^(.*?)\s*(\d+\s*[:,.]\s*\d[\d\s,.\-–]*)$/.exec(reference.trim());
  return m && m[1] ? { book: m[1], nums: m[2].replace(/\s+/g, '') } : { book: reference.trim(), nums: '' };
}

export const LOCALES: Record<string, string> = { de: 'de-DE', en: 'en-GB', ro: 'ro-RO', ru: 'ru-RU' };

/** Eticheta de deasupra versetului zilei, in locul datei si a orei. */
export const VERSE_LABEL: Record<string, string> = { de: 'Vers des Tages', en: 'Verse of the Day', ro: 'Versetul zilei', ru: 'Стих дня' };

/**
 * Trecere foarte lina de la imagine la pagina: o masca cu opacitate care scade dupa o curba (cosinus), nu liniar,
 * ca sa nu se vada nicio margine. Pastreaza imaginea plina pana la `from` (0-1 din inaltime), apoi o „topeste" ca ceata.
 */
export function smokeMask(from = 0.4, steps = 14): string {
  const stops: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const alpha = 0.5 + 0.5 * Math.cos(Math.PI * Math.pow(t, 0.9));
    const pos = (from + (1 - from) * t) * 100;
    stops.push(`rgba(0,0,0,${alpha.toFixed(3)}) ${pos.toFixed(1)}%`);
  }
  return `linear-gradient(to bottom, #000 0%, #000 ${(from * 100).toFixed(1)}%, ${stops.join(', ')})`;
}

/**
 * Gradient fara linii vizibile: opacitatea scade dupa o curba cosinus, de la `alpha` la 0.
 * `rgb` = „255,255,255" pentru alb sau „0,0,0" pentru negru.
 */
export function softFade(rgb: string, alpha: number, direction: 'to bottom' | 'to top' = 'to bottom', steps = 12, power = 1): string {
  const stops: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = alpha * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * t), power);
    stops.push(`rgba(${rgb},${a.toFixed(4)}) ${(t * 100).toFixed(1)}%`);
  }
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}
