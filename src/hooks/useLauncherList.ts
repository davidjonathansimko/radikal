'use client';

// Paginile Blogs si Zeugnisse pe telefon: lista curata (stil Launcher 01 / Spotify) sau lista clasica, dupa alegerea din admin (separat pentru fiecare).

import { useMobileLayout } from '@/hooks/useMobileLayout';
import { isLauncherLayout, useUiSettings } from '@/lib/uiSettings';

export function useLauncherList(page: 'blogs' | 'tests' = 'blogs'): boolean {
  const ui = useUiSettings();
  const mobile = useMobileLayout();
  if (!mobile) return false;
  const style = page === 'tests' ? ui.listStyleTests : ui.listStyle;
  if (style === 'launcher') return true;
  if (style === 'classic') return false;
  return isLauncherLayout(ui.appLayout);
}
