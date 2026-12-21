'use client';

// Descurajare capturi de ecran / ecran inregistrat — DOAR pentru cititori, niciodata pentru admin.
//
// LIMITARE (spusa cinstit): un site sau o aplicatie PWA instalata NU poate bloca captura de ecran
// facuta cu butoanele telefonului, nici Win+Shift+S, nici inregistrarea ecranului din sistem
// (asta cere FLAG_SECURE intr-o aplicatie Android nativa). Aici facem doar ce poate browserul:
// tiparire blocata, acoperire la PrintScreen / la trecerea in fundal, imagini fara salvare
// si un filigran fin care face o captura scursa sa poata fi urmarita.
//
// Nimic de aici nu opreste, nu pune pe pauza si nu atinge sunetul. Acoperirea nu prinde clickuri
// (pointer-events: none) si se retrage singura, deci cititorul nu ramane niciodata blocat.

import React, { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase';
import { isAdminUser } from '@/lib/isAdmin';
import { useUiSettings } from '@/lib/uiSettings';

const FLASH_MS = 2500;
const Z_COVER = 2147483000;
const Z_MARK = 2147482000;

// Imagini (si copertile facute cu background-image) care nu se salveaza / nu se trag.
const IMG_SELECTOR = 'img,picture,video,canvas,[data-no-save],[style*="url("]';

const GUARD_CSS = [
  '@media print{html body{display:none !important}}',
  'img,picture{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none}',
  '[data-no-save]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}',
].join('');

type Who = { admin: boolean; tag: string | null };

function markBackground(tag: string | null): string {
  const label = tag ? `RADIKAL. · ${tag}` : 'RADIKAL.';
  // Alb cu contur negru: se vede si pe tema inchisa, si pe cea deschisa, dar foarte discret.
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="170">' +
    '<text x="130" y="85" text-anchor="middle" transform="rotate(-28 130 85)" ' +
    'font-family="Arial,sans-serif" font-size="17" font-weight="700" letter-spacing="2" ' +
    `fill="#fff" stroke="#000" stroke-width="0.6">${label}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
}

const isFinePointer = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;

export default function ScreenGuard() {
  const ui = useUiSettings();
  // null = inca nu stim cine e; pana atunci nu facem nimic (adminul nu trebuie sa vada nicio clipire).
  const [who, setWho] = useState<Who | null>(null);
  const [flashing, setFlashing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wipeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = ui.screenGuard !== false && who !== null && !who.admin;
  const showMark = active && ui.screenWatermark === true;

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    const apply = (user: User | null | undefined) => {
      if (cancelled) return;
      const next: Who = {
        admin: isAdminUser(user),
        tag: user?.id ? user.id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || null : null,
      };
      setWho((prev) => (prev && prev.admin === next.admin && prev.tag === next.tag ? prev : next));
    };
    try {
      const supabase = createClient();
      supabase.auth
        .getSession()
        .then(({ data }) => apply(data.session?.user))
        .catch(() => apply(null));
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => apply(session?.user));
      unsubscribe = () => sub.subscription.unsubscribe();
    } catch {
      apply(null);
    }
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setFlashing(false);
      setHidden(false);
      setBlurred(false);
      return;
    }

    const wipeClipboard = () => {
      try {
        void navigator.clipboard?.writeText('').catch(() => {});
      } catch {
        /* clipboard blocat — ramane doar acoperirea */
      }
    };
    const flash = () => {
      setFlashing(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlashing(false), FLASH_MS);
      // PrintScreen pune poza in clipboard dupa eveniment: golim si imediat, si putin mai tarziu.
      wipeClipboard();
      if (wipeTimer.current) clearTimeout(wipeTimer.current);
      wipeTimer.current = setTimeout(wipeClipboard, 400);
    };

    const onKey = (e: KeyboardEvent) => {
      const key = e.key;
      if (key === 'PrintScreen' || key === 'Snapshot' || e.code === 'PrintScreen') {
        flash();
        return;
      }
      if (e.type !== 'keydown') return;
      const lower = (key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (lower === 'p' || lower === 's')) {
        e.preventDefault();
        flash();
        return;
      }
      if (e.metaKey && e.shiftKey && /^(Digit|Numpad)[345]$/.test(e.code || '')) flash();
    };

    const syncVisibility = () => setHidden(document.visibilityState === 'hidden');
    const onPageHide = () => setHidden(true);
    const onBlur = () => {
      // doar desktop; un iframe (video incorporat) care ia focusul nu e „iesire din aplicatie"
      if (!isFinePointer() || document.activeElement?.tagName === 'IFRAME') return;
      setBlurred(true);
    };
    const release = () => setBlurred(false);

    const onContextMenu = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(IMG_SELECTOR)) e.preventDefault();
    };
    const onDragStart = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('img,picture')) e.preventDefault();
    };

    const touched = new Set<HTMLImageElement>();
    const lockImg = (img: HTMLImageElement) => {
      if (img.getAttribute('draggable') === 'false') return;
      img.setAttribute('draggable', 'false');
      touched.add(img);
    };
    const lockWithin = (node: ParentNode) => {
      if (node instanceof HTMLImageElement) lockImg(node);
      node.querySelectorAll?.('img').forEach(lockImg);
    };
    lockWithin(document);
    const observer =
      typeof MutationObserver === 'function'
        ? new MutationObserver((records) => {
            records.forEach((r) => r.addedNodes.forEach((n) => n.nodeType === 1 && lockWithin(n as Element)));
          })
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    syncVisibility();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('beforeprint', flash);
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', syncVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', release);
    window.addEventListener('pointerdown', release, true);
    window.addEventListener('touchstart', release, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('dragstart', onDragStart, true);

    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('beforeprint', flash);
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', syncVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', release);
      window.removeEventListener('pointerdown', release, true);
      window.removeEventListener('touchstart', release, true);
      document.removeEventListener('contextmenu', onContextMenu, true);
      document.removeEventListener('dragstart', onDragStart, true);
      observer?.disconnect();
      touched.forEach((img) => img.removeAttribute('draggable'));
      if (flashTimer.current) clearTimeout(flashTimer.current);
      if (wipeTimer.current) clearTimeout(wipeTimer.current);
      setFlashing(false);
      setHidden(false);
      setBlurred(false);
    };
  }, [active]);

  if (!active) return null;

  const covered = flashing || hidden || blurred;

  return (
    <>
      <style data-screen-guard="" dangerouslySetInnerHTML={{ __html: GUARD_CSS }} />
      {showMark && (
        <div
          aria-hidden="true"
          data-screen-watermark=""
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: Z_MARK,
            pointerEvents: 'none',
            opacity: 0.045,
            backgroundImage: markBackground(who?.tag ?? null),
            backgroundRepeat: 'repeat',
          }}
        />
      )}
      {covered && (
        <div
          aria-hidden="true"
          data-screen-cover=""
          style={{ position: 'fixed', inset: 0, zIndex: Z_COVER, pointerEvents: 'none', background: '#000' }}
        />
      )}
    </>
  );
}
