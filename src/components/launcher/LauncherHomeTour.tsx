'use client';

// Tutorialul paginii principale in stil Launcher. Fiecare aspect (si Launcher 04 cu/fara liste) are propriul tutorial, salvat separat.

import { useMemo } from 'react';
import PageTour from '@/components/PageTour';
import { getLauncherHomeTour, homeTourId, homeTourVariants } from '@/lib/tours';
import type { UiSettings } from '@/lib/uiSettings';

export default function LauncherHomeTour({ variant, ui }: { variant: string; ui: Pick<UiSettings, 'miniPlayer' | 'heroLatest'> }) {
  const lists = variant === 'launcher3' || (variant === 'launcher4' && ui.heroLatest);
  const supported = (homeTourVariants as readonly string[]).includes(variant);
  const steps = useMemo(
    () => getLauncherHomeTour(variant, { miniPlayer: ui.miniPlayer, lists }),
    [variant, ui.miniPlayer, lists],
  );
  if (!supported) return null;
  return <PageTour id={homeTourId(variant, lists)} steps={steps} />;
}
