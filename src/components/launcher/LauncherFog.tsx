'use client';

// Fum lin pe fundal pentru Launcher 02/03: un gradient cu opacitate care scade dupa o curba (nu liniar), plus un graunte
// foarte fin care sparge „treptele” vizibile pe ecranele cu 8 biti. Pe pagina luminoasa e gri deschis, pe cea intunecata alb stins.

import React from 'react';
import { softFade } from '@/lib/launcherBg';

interface Props {
  height: number;
  /** Opacitatea de sus, pe tema luminoasa (negru) si pe cea intunecata (alb). */
  light: number;
  dark: number;
}

export default function LauncherFog({ height, light, dark }: Props) {
  const mask = softFade('0,0,0', 1);
  // Puterea 1.6: griul sta mai aproape de sus si se stinge repede spre mijloc, ca umbra sa fie moale, nu un panou gri.
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10" style={{ height }}>
      <div className="absolute inset-0 dark:hidden" style={{ backgroundImage: softFade('0,0,0', light, 'to bottom', 14, 1.6) }} />
      <div className="absolute inset-0 hidden dark:block" style={{ backgroundImage: softFade('255,255,255', dark, 'to bottom', 14, 1.6) }} />
      <div className="launcher-dither absolute inset-0" style={{ WebkitMaskImage: mask, maskImage: mask }} />
    </div>
  );
}
