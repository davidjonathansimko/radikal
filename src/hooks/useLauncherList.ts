'use client';

// Paginile Blogs si Zeugnisse pe telefon: lista curata (stil Launcher 01 / Spotify) sau lista clasica, dupa alegerea din admin.

import { useMobileLayout } from '@/hooks/useMobileLayout';
import { isLauncherLayout, useUiSettings } from '@/lib/uiSettings';

export function useLauncherList(): boolean {
  const ui = useUiSettings();
  const mobile = useMobileLayout();
  if (!mobile) return false;
  if (ui.listStyle === 'launcher') return true;
  if (ui.listStyle === 'classic') return false;
  return isLauncherLayout(ui.appLayout);
}
