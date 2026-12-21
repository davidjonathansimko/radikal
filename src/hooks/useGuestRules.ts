'use client';

import { useSyncExternalStore } from 'react';
import { getGuestRules, subscribeGuestRules } from '@/lib/listenGate';
import type { GuestRules } from '@/lib/guestAccess';

/** Regulile vizitatorului din cache (null = încă neîncărcate sau utilizator cu cont). */
export function useGuestRules(): GuestRules | null {
  return useSyncExternalStore(subscribeGuestRules, getGuestRules, () => null);
}
