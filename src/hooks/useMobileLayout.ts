'use client';

import { useSyncExternalStore } from 'react';

// Acelasi prag ca `lg:` din Tailwind: sub 1024 px e telefon sau tableta.
const QUERY = '(max-width: 1023.98px)';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** `true` pe ecran de telefon/tableta; pe server si la prima randare, `false`. */
export function useMobileLayout(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
