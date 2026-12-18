'use client';

// Imaginea de fundal a Launcher 04-06 / Desktop 02: cea aleasa din aplicatie sau imaginea proprie, cu editarea facuta din admin
// (lumina, contrast, alb-negru, sepia, noise, grain, vignette...), exact ca la reels. Se aseaza intr-un parinte cu `position`.

import React from 'react';
import Image from 'next/image';
import ImageEffectLayers from '@/components/ImageEffectLayers';
import type { LauncherImageInfo } from '@/lib/launcherBg';

interface Props {
  img: LauncherImageInfo;
  priority?: boolean;
  quality?: number;
  sizes?: string;
  objectPosition?: string;
}

export default function LauncherPhoto({ img, priority = true, quality = 90, sizes = '100vw', objectPosition = '50% 50%' }: Props) {
  return (
    <>
      <Image src={img.src} alt="" fill priority={priority} quality={quality} sizes={sizes} unoptimized={!img.optimized} className="object-cover" style={{ objectPosition, filter: img.filter }} />
      {img.fx && <ImageEffectLayers settings={img.fx} zIndex={1} />}
    </>
  );
}
