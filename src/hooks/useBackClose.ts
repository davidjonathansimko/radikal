'use client';

import { useEffect, useRef } from 'react';

let leavingByLink = false;

/** De apelat la click pe un link din fereastra (cu `replace`): semnul din istoric e inlocuit de navigare, nu scos cu „inapoi". */
export function backCloseLeavingByLink(): void {
  leavingByLink = true;
}

/** Pozitia paginii chiar daca ea e „inghetata" sub o fereastra (body fix, cu `top` negativ). */
function readScroll(): number {
  const b = document.body;
  if (b.style.position === 'fixed') {
    const top = parseFloat(b.style.top);
    if (Number.isFinite(top)) return Math.max(0, -top);
  }
  return window.scrollY;
}

/** Dupa ce fereastra se inchide (si „inapoi" a trecut prin istoric), pagina ramane unde era, nu sare sus. */
function holdScroll(y: number): void {
  if (y <= 0) return;
  let touched = false;
  const stop = () => (touched = true);
  const events = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const;
  events.forEach((ev) => window.addEventListener(ev, stop, { passive: true, once: true }));
  const place = () => {
    if (!touched && Math.abs(window.scrollY - y) > 2 && document.body.style.position !== 'fixed') window.scrollTo({ top: y, behavior: 'instant' });
  };
  [0, 60, 160, 350, 700].forEach((ms) => window.setTimeout(place, ms));
  window.setTimeout(() => events.forEach((ev) => window.removeEventListener(ev, stop)), 800);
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
    const y0 = readScroll();
    const marker = { radikalBackClose: Math.random() };
    window.history.pushState(marker, '');
    let consumed = false;
    const onPop = () => {
      consumed = true;
      closeRef.current();
      holdScroll(y0);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (leavingByLink) {
        leavingByLink = false;
        return;
      }
      const state = window.history.state as { radikalBackClose?: number } | null;
      if (!consumed && state?.radikalBackClose === marker.radikalBackClose) {
        window.history.back();
        holdScroll(y0);
      }
    };
  }, [active]);
}
