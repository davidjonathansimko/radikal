'use client';

// Cand cititorul selecteaza un pasaj dintr-un articol / o marturie / o devotiune, apare un semn de carte mic; il salveaza,
// cu o nota privata, in „Meine Stellen" (lista e doar in meniul „Mehr"). Activ doar daca optiunea e pornita din admin.

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { useUiSettings } from '@/lib/uiSettings';
import { useLanguage } from '@/hooks/useLanguage';
import { addBookmark, isReadablePath, BOOKMARK_TEXTS } from '@/lib/bookmarks';

interface Picked {
  text: string;
  rect: { left: number; top: number; bottom: number };
}

const MIN = 8;
const MAX = 700;

export default function BookmarkSelection() {
  const ui = useUiSettings();
  const pathname = usePathname() || '/';
  const { language } = useLanguage();
  const t = BOOKMARK_TEXTS[language] ?? BOOKMARK_TEXTS.de;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [toast, setToast] = useState(false);
  const timer = useRef(0);
  const active = ui.bookmarks && isReadablePath(pathname);

  useEffect(() => {
    if (!active) {
      setPicked(null);
      setEditing(null);
      return;
    }
    const onChange = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        const sel = window.getSelection();
        // Cand ShareSelection e activ (articole), el gestioneaza selectia si adauga singur semnul de carte.
        if (document.documentElement.hasAttribute('data-share-selection') || !sel || sel.isCollapsed || sel.rangeCount === 0) {
          setPicked(null);
          return;
        }
        const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
        if (!node || !node.closest('main, article') || node.closest('input, textarea, nav, [data-no-bookmark]')) {
          setPicked(null);
          return;
        }
        const text = sel.toString().replace(/\s+/g, ' ').trim();
        if (text.length < MIN || text.length > MAX) {
          setPicked(null);
          return;
        }
        const r = sel.getRangeAt(0).getBoundingClientRect();
        setPicked({ text, rect: { left: r.left, top: r.top, bottom: r.bottom } });
      }, 180);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener('selectionchange', onChange);
    };
  }, [active]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!active || typeof document === 'undefined') return null;

  const save = () => {
    if (!editing) return;
    addBookmark({ href: pathname, title: document.title.replace(/\s*[|·-]\s*RADIKAL.*$/i, '').trim() || pathname, quote: editing, note: note.trim().slice(0, 1000) });
    setEditing(null);
    setNote('');
    setPicked(null);
    window.getSelection()?.removeAllRanges();
    setToast(true);
  };

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const btnTop = picked ? (picked.rect.bottom + 76 > vh ? Math.max(8, picked.rect.top - 52) : picked.rect.bottom + 30) : 0;
  const btnLeft = picked ? Math.min(Math.max(8, picked.rect.left), vw - 52) : 0;

  return createPortal(
    <>
      {picked && !editing && (
        <button
          type="button"
          data-testid="bookmark-pick"
          aria-label={t.menu}
          title={t.menu}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            setEditing(picked.text);
            setNote('');
          }}
          className="force-white-text fixed z-[330] flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-neutral-900/95 shadow-xl backdrop-blur"
          style={{ top: btnTop, left: btnLeft, minHeight: 0, minWidth: 0 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
          </svg>
        </button>
      )}

      {editing && (
        <div className="force-white-text fixed inset-x-3 z-[331] mx-auto max-w-md rounded-2xl border border-white/20 bg-neutral-900/97 p-3 shadow-2xl backdrop-blur" style={{ bottom: 'calc(var(--bar-space, 12px) + 16px)' }} role="dialog" aria-label={t.menu} data-testid="bookmark-sheet">
          <p className="line-clamp-3 border-l-2 border-white/30 pl-2 text-sm italic opacity-85">{editing}</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.notePh}
            rows={2}
            maxLength={1000}
            className="mt-2 w-full resize-none rounded-lg border border-white/20 bg-transparent p-2 text-sm text-white placeholder:text-white/45"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-white/25 px-3 py-1.5 text-sm" style={{ minHeight: 0 }}>
              {t.cancel}
            </button>
            <button type="button" onClick={save} data-testid="bookmark-save" className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-black" style={{ minHeight: 0 }}>
              {t.save}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="force-white-text fixed inset-x-0 z-[332] mx-auto w-fit max-w-[90vw] rounded-full border border-white/20 bg-neutral-900/95 px-4 py-2 text-sm shadow-xl" style={{ bottom: 'calc(var(--bar-space, 12px) + 24px)' }} role="status">
          {t.saved}
        </div>
      )}
    </>,
    document.body,
  );
}
