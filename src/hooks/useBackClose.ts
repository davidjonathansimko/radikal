'use client';

import { useEffect, useRef } from 'react';

let leavingByLink = false;

/** De apelat la click pe un link din fereastra (cu `replace`): semnul din istoric e inlocuit de navigare, nu scos cu „inapoi". */
export function backCloseLeavingByLink(): void {
  leavingByLink = true;
}

/**
 * Butonul „inapoi" al telefonului inchide fereastra (nu iese din aplicatie).
 * Cat e `active`, in istoric sta un semn; „inapoi" il consuma si apeleaza `onClose`.
 * Daca fereastra se inchide altfel (X, glisare), semnul se scoate singur.
 * Linkurile din fereastra trebuie sa foloseasca `replace`, ca semnul sa fie inlocuit, nu lasat in urma.
 */
export function useBackClose(active: boolean, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const marker = { radikalBackClose: Math.random() };
    window.history.pushState(marker, '');
    let consumed = false;
    const onPop = () => {
      consumed = true;
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (leavingByLink) {
        leavingByLink = false;
        return;
      }
      const state = window.history.state as { radikalBackClose?: number } | null;
      if (!consumed && state?.radikalBackClose === marker.radikalBackClose) window.history.back();
    };
  }, [active]);
}
