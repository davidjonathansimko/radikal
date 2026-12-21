// Rubricile din meniul principal: aceleasi in meniul hamburger si pe ecranul Launcher.

import { CONTENT_KINDS } from '@/lib/contentKinds';
import { newsMenuLabel } from '@/hooks/useNewsMenu';
import { GUEST_BLOCKED_PREFIX, pageIdForPath } from '@/lib/guestAccess';

export interface MenuItem {
  href: string;
  label: string;
  /** Semnul rosu (!) de langa „Noutati". */
  important?: boolean;
}

/** `home`: pe ecranul Launcher, „Vers des Tages" si „Kontakt" se pot ascunde din lista (raman in meniul complet). */
export function buildMenuItems(language: string, enabledPages: Set<string>, newsVisible: boolean, home?: { verse: boolean; contact: boolean }): MenuItem[] {
  const pick = (de: string, en: string, ro: string, ru: string) =>
    language === 'de' ? de : language === 'en' ? en : language === 'ro' ? ro : ru;

  return [
    { href: '/blogs', label: pick('Blogs', 'Blogs', 'Bloguri', 'Блоги') },
    { href: '/marturii', label: pick('Zeugnisse', 'Testimonies', 'Mărturii', 'Свидетельства') },
    // Apar doar daca le-ai pornit din Setari -> Pagini.
    ...(enabledPages.has('andacht') ? [{ href: '/andacht', label: CONTENT_KINDS.andacht.title[language] || CONTENT_KINDS.andacht.title.de }] : []),
    ...(enabledPages.has('copii') ? [{ href: '/copii', label: CONTENT_KINDS.copii.title[language] || CONTENT_KINDS.copii.title.de }] : []),
    ...(enabledPages.has('verset') && (!home || home.verse) ? [{ href: '/verset', label: pick('Vers des Tages', 'Verse of the Day', 'Versetul zilei', 'Стих дня') }] : []),
    ...(enabledPages.has('reels') ? [{ href: '/reels', label: 'Reels' }] : []),
    { href: '/about', label: pick('Über', 'About', 'Despre', 'О нас') },
    ...(!home || home.contact ? [{ href: '/contact', label: pick('Kontakt', 'Contact', 'Contact', 'Контакт') }] : []),
    ...(newsVisible ? [{ href: '/news', label: newsMenuLabel(language), important: true }] : []),
  ].filter((i) => !enabledPages.has(`${GUEST_BLOCKED_PREFIX}${pageIdForPath(i.href)}`));
}
