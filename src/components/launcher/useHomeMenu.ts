'use client';

// Rubricile de pe ecranul Launcher: ca in meniul complet, dar „Vers des Tages" si „Kontakt" apar doar daca asa ai ales din admin.

import { useLanguage } from '@/hooks/useLanguage';
import { useNewsMenu } from '@/hooks/useNewsMenu';
import { buildMenuItems, type MenuItem } from '@/lib/menuItems';
import { useUiSettings } from '@/lib/uiSettings';

export const MORE_LABEL: Record<string, string> = { de: 'Mehr', en: 'More', ro: 'Mai mult', ru: 'Ещё' };
export const NEW_LABEL: Record<string, string> = { de: 'Neu', en: 'New', ro: 'Nou', ru: 'Новое' };

export function useHomeMenu(enabledPages: Set<string>): { lang: string; items: MenuItem[] } {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const news = useNewsMenu();
  const ui = useUiSettings();
  const items = buildMenuItems(lang, enabledPages, news.visible, { verse: ui.homeVerseItem, contact: ui.homeContact });
  return { lang, items };
}
