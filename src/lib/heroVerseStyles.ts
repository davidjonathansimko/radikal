// Cum arata textul versetului zilei pe prima pagina a Launcher 04: stilul de baza („elegant") si inca 6, alese din admin.

import type { CSSProperties } from 'react';

export type HeroVerseStyle = 'elegant' | 'playfair' | 'baskerville' | 'bodoni' | 'script' | 'caps' | 'modern';

export interface HeroVerseStyleDef {
  id: HeroVerseStyle;
  title: string;
  text: string;
  /** Inmultitorul marimii de baza (fiecare font are alta inaltime a literelor). */
  scale: number;
  css: CSSProperties;
}

export const HERO_VERSE_STYLES: HeroVerseStyleDef[] = [
  {
    id: 'elegant',
    title: 'Elegant (ca până acum)',
    text: 'Cormorant Garamond cursiv, fin și luminos.',
    scale: 1,
    css: { fontFamily: '"Cormorant Garamond", "EB Garamond", Georgia, serif', fontStyle: 'italic', fontWeight: 500, lineHeight: 1.5, letterSpacing: '0.01em' },
  },
  {
    id: 'playfair',
    title: 'Playfair (revistă de modă)',
    text: 'Playfair Display cursiv: contrast puternic, ca într-o revistă.',
    scale: 0.86,
    css: { fontFamily: '"Playfair Display", Georgia, serif', fontStyle: 'italic', fontWeight: 400, lineHeight: 1.5, letterSpacing: '0.005em' },
  },
  {
    id: 'baskerville',
    title: 'Baskerville (carte veche)',
    text: 'Libre Baskerville cursiv: ca într-o Biblie tipărită.',
    scale: 0.78,
    css: { fontFamily: '"Libre Baskerville", Georgia, serif', fontStyle: 'italic', fontWeight: 400, lineHeight: 1.62, letterSpacing: '0' },
  },
  {
    id: 'bodoni',
    title: 'Bodoni (afiș)',
    text: 'Bodoni Moda cursiv: litere înalte, foarte elegante.',
    scale: 0.88,
    css: { fontFamily: '"Bodoni Moda", "Playfair Display", Georgia, serif', fontStyle: 'italic', fontWeight: 400, lineHeight: 1.5, letterSpacing: '0.005em' },
  },
  {
    id: 'script',
    title: 'Scris de mână (caligrafie)',
    text: 'Marck Script: scris cu pana, rotund și cald.',
    scale: 1.02,
    css: { fontFamily: '"Marck Script", "Caveat", "Cormorant Garamond", cursive', fontStyle: 'normal', fontWeight: 400, lineHeight: 1.45, letterSpacing: '0.01em' },
  },
  {
    id: 'caps',
    title: 'Majuscule (inscripție)',
    text: 'Cinzel cu litere mari, spațiate, ca o inscripție pe piatră.',
    scale: 0.6,
    css: { fontFamily: 'Cinzel, Georgia, serif', fontStyle: 'normal', fontWeight: 400, lineHeight: 1.8, letterSpacing: '0.09em', textTransform: 'uppercase' },
  },
  {
    id: 'modern',
    title: 'Modern (subțire, aerisit)',
    text: 'Montserrat subțire, fără serife, curat și modern.',
    scale: 0.7,
    css: { fontFamily: 'Montserrat, "Segoe UI", sans-serif', fontStyle: 'normal', fontWeight: 300, lineHeight: 1.7, letterSpacing: '0.015em' },
  },
];

export function heroVerseStyle(id: string | undefined): HeroVerseStyleDef {
  return HERO_VERSE_STYLES.find((s) => s.id === id) ?? HERO_VERSE_STYLES[0];
}
