'use client';

// Tutorialul listei in stil Launcher (Blogs / Zeugnisse). E separat de cel al paginii obisnuite, fiindca elementele difera.

import { useMemo } from 'react';
import PageTour from '@/components/PageTour';
import { getLauncherListTour, TOUR_IDS } from '@/lib/tours';
import type { UiSettings } from '@/lib/uiSettings';

export default function LauncherListTour({ kind, ui }: { kind: 'blogs' | 'marturii'; ui: Pick<UiSettings, 'miniPlayer'> }) {
  const steps = useMemo(() => getLauncherListTour(kind, { miniPlayer: ui.miniPlayer }), [kind, ui.miniPlayer]);
  return <PageTour id={kind === 'blogs' ? TOUR_IDS.launcherBlogs : TOUR_IDS.launcherMarturii} steps={steps} />;
}
