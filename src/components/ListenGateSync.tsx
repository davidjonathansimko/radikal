'use client';

// Umple cache-ul din `listenGate` cu regulile vizitatorilor, ca `canListen` sa fie sincron.
// Cei cu cont nu au nevoie de reguli: cache-ul ramane gol, iar `canListen` raspunde „da".

import { useEffect } from 'react';
import { useGuestMode } from '@/hooks/useGuestMode';
import { fetchGuestRules } from '@/lib/pageSettings';
import { setGuestRules } from '@/lib/listenGate';

export default function ListenGateSync() {
  const { isGuest } = useGuestMode();

  useEffect(() => {
    if (!isGuest) {
      setGuestRules(null);
      return;
    }
    let alive = true;
    const load = () => {
      void fetchGuestRules().then((r) => {
        if (alive && r) setGuestRules(r);
      });
    };
    load();
    // Adminul poate schimba regulile cat timp vizitatorul navigheaza.
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isGuest]);

  return null;
}
