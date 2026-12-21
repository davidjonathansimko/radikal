'use client';

// Pagina inchisa vizitatorilor din admin: vizitatorul vede ecranul „autentifica-te"
// in locul continutului. Verificare doar in browser (nu exista sesiune pe server).

import { usePathname } from 'next/navigation';
import GuestLoginGate from '@/components/GuestLoginGate';
import { useGuestMode } from '@/hooks/useGuestMode';
import { useGuestRules } from '@/hooks/useGuestRules';
import { useLanguage } from '@/hooks/useLanguage';
import { guestPathAllowed } from '@/lib/guestAccess';

const HOME_LABEL: Record<string, string> = {
  de: 'Zur Startseite',
  en: 'Back to home',
  ro: 'Înapoi la pagina principală',
  ru: 'На главную',
};

export default function GuestPageGuard() {
  const pathname = usePathname();
  const { isGuest } = useGuestMode();
  const rules = useGuestRules();
  const { language } = useLanguage();

  if (!isGuest || !rules || guestPathAllowed(rules, pathname)) return null;
  return <GuestLoginGate variant="page" backHref="/" backLabel={HOME_LABEL[language] ?? HOME_LABEL.de} />;
}
