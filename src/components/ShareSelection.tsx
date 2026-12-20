'use client';

// Text din articol -> imagine de partajat.
// Cu `protect`: textul nu se poate selecta, copia sau trage. Singura actiune e atingerea unei propozitii,
// care se coloreaza si arata butonul „Als Bild teilen". Fara `protect`: se selecteaza liber, ca inainte.

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '@/hooks/useLanguage';
import { shareVerseImage, IMAGE_SAVED } from '@/lib/shareImage';
import { useUiSettings } from '@/lib/uiSettings';
import { addBookmark, BOOKMARK_TEXTS } from '@/lib/bookmarks';

const LABEL: Record<string, string> = {
  de: 'Als Bild teilen',
  en: 'Share as image',
  ro: 'Trimite ca imagine',
  ru: 'Поделиться картинкой',
};

const HIGHLIGHT = 'radikal-share';

interface HighlightApi {
  highlights?: { set: (name: string, value: unknown) => void; delete: (name: string) => void };
}
declare const Highlight: (new (...ranges: Range[]) => unknown) | undefined;

interface Props {
  /** Selectorul zonei cu text. */
  scope: string;
  imageUrl?: string | null;
  title?: string;
  enabled?: boolean;
  protect?: boolean;
  /** false = textul ramane protejat, dar nu apare butonul de imagine. */
  canShare?: boolean;
}

/** Punctul din text pe care s-a atins (nod text + pozitie). */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  if (doc.caretRangeFromPoint) {
    const r = doc.caretRangeFromPoint(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  }
  const p = doc.caretPositionFromPoint?.(x, y);
  return p ? { node: p.offsetNode, offset: p.offset } : null;
}

/** Propozitia care contine pozitia atinsa, ca Range. */
function sentenceRange(scope: Element, x: number, y: number): { range: Range; text: string } | null {
  const caret = caretAt(x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE || !scope.contains(caret.node)) return null;

  const block = (caret.node.parentElement?.closest('p, li, blockquote, h2, h3, div') ?? scope) as Element;
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; start: number }[] = [];
  let full = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    nodes.push({ node: n as Text, start: full.length });
    full += (n as Text).data;
  }
  const hit = nodes.find((n) => n.node === caret.node);
  if (!hit) return null;
  const idx = hit.start + caret.offset;

  const isEnd = (i: number) => /[.!?…]/.test(full[i]) && (i + 1 >= full.length || /[\s"“”„»)]/.test(full[i + 1]));
  let from = 0;
  for (let i = Math.min(idx, full.length) - 1; i >= 0; i--) {
    if (isEnd(i)) {
      from = i + 1;
      break;
    }
  }
  let to = full.length;
  for (let i = Math.max(idx, 0); i < full.length; i++) {
    if (isEnd(i)) {
      to = i + 1;
      break;
    }
  }
  while (from < to && /\s/.test(full[from])) from++;
  if (to - from < 8) return null;

  const locate = (pos: number) => {
    for (let k = nodes.length - 1; k >= 0; k--) if (pos >= nodes[k].start) return { node: nodes[k].node, offset: pos - nodes[k].start };
    return { node: nodes[0].node, offset: 0 };
  };
  const a = locate(from);
  const b = locate(to);
  const range = document.createRange();
  range.setStart(a.node, Math.min(a.offset, a.node.data.length));
  range.setEnd(b.node, Math.min(b.offset, b.node.data.length));
  return { range, text: full.slice(from, to).replace(/\s+/g, ' ').trim() };
}

export default function ShareSelection({ scope, imageUrl, title, enabled = true, protect = false, canShare = true }: Props) {
  const { language } = useLanguage();
  const ui = useUiSettings();
  // Semnul de carte („Meine Stellen") apare langa „Als Bild teilen", sau singur daca imaginea e oprita.
  const canPick = canShare || ui.bookmarks;
  const [pos, setPos] = useState<{ x: number; y: number; text: string } | null>(null);
  const [note, setNote] = useState('');
  const keepRef = useRef(false);
  // Cu text protejat: mai multe propozitii alese una dupa alta (atingi din nou o propozitie ca s-o scoti).
  const selRef = useRef<{ range: Range; text: string }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);

  const clearHighlight = () => {
    try {
      (CSS as unknown as HighlightApi).highlights?.delete(HIGHLIGHT);
    } catch {
      /* fara Custom Highlight API */
    }
  };

  // ---- Fara protectie: selectie libera, ca inainte ----
  useEffect(() => {
    if (!enabled || protect || !canPick) return;
    let timer: number | undefined;

    const update = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setPos(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, ' ').trim();
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
      if (!el || !el.closest(scope) || text.length < 12 || text.length > 700) {
        setPos(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      const x = Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90);
      const y = Math.min(rect.bottom + 14, window.innerHeight - 70);
      setPos({ x, y, text });
    };

    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 250);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onChange);
    };
  }, [scope, enabled, protect, canPick]);

  // ---- Cu protectie: fara selectie/copiere, doar atingerea unei propozitii ----
  useEffect(() => {
    if (!enabled || !protect) return;
    document.documentElement.classList.add('text-protect');

    const inScope = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest(scope));
    const block = (e: Event) => {
      if (inScope(e.target)) e.preventDefault();
    };
    const events = ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'] as const;
    events.forEach((n) => document.addEventListener(n, block));

    let downX = 0;
    let downY = 0;
    const refresh = () => {
      const list = selRef.current;
      try {
        const hl = (CSS as unknown as HighlightApi).highlights;
        if (list.length && typeof Highlight !== 'undefined') hl?.set(HIGHLIGHT, new Highlight(...list.map((s) => s.range)));
        else hl?.delete(HIGHLIGHT);
      } catch {
        /* fara colorare, butonul ramane */
      }
      setPicked(list.map((s) => s.text));
    };
    const clearAll = () => {
      selRef.current = [];
      refresh();
    };
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (keepRef.current) return;
      if (Math.abs(e.clientX - downX) > 8 || Math.abs(e.clientY - downY) > 8) return;
      const target = e.target as Element | null;
      // Atingerea butonului „Als Bild teilen" nu trebuie sa stearga selectia: pointerup vine inaintea click-ului.
      if (target?.closest('[data-no-share]')) return;
      if (!target || !target.closest(scope)) {
        clearAll();
        return;
      }
      if (target.closest('a, button, .bible-ref, [data-no-share]')) return;
      if (!canPick) return;
      const scopeEl = target.closest(scope)!;
      const hit = sentenceRange(scopeEl, e.clientX, e.clientY);
      if (!hit) {
        clearAll();
        return;
      }
      const same = selRef.current.findIndex(
        (s) => s.range.compareBoundaryPoints(Range.START_TO_START, hit.range) === 0 && s.range.compareBoundaryPoints(Range.END_TO_END, hit.range) === 0,
      );
      if (same >= 0) selRef.current = selRef.current.filter((_, i) => i !== same);
      else selRef.current = [...selRef.current, { range: hit.range, text: hit.text }];
      refresh();
    };
    const onScroll = () => {
      /* selectia ramane la derulare: poti alege propozitii din tot articolul */
    };

    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.documentElement.classList.remove('text-protect');
      events.forEach((n) => document.removeEventListener(n, block));
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      window.removeEventListener('scroll', onScroll);
      selRef.current = [];
      setPicked([]);
      clearHighlight();
    };
  }, [scope, enabled, protect, canPick]);

  // Semnal pentru semnul de carte de sine statator: aici selectia o gestioneaza ShareSelection.
  useEffect(() => {
    if (!enabled) return;
    document.documentElement.setAttribute('data-share-selection', '1');
    return () => document.documentElement.removeAttribute('data-share-selection');
  }, [enabled]);

  if (!enabled || typeof document === 'undefined') return null;

  /** Salveaza in „Meine Stellen" propozitiile alese (sau selectia libera), fara sa mai ceara nimic; nota se adauga in lista. */
  const bookmark = () => {
    const ordered = selRef.current.length
      ? [...selRef.current].sort((a, b) => a.range.compareBoundaryPoints(Range.START_TO_START, b.range)).map((s) => s.text).join(' ')
      : pos?.text;
    if (!ordered) return;
    keepRef.current = true;
    addBookmark({ href: window.location.pathname, title: (title ?? document.title).replace(/\s*[|·-]\s*RADIKAL.*$/i, '').trim() || window.location.pathname, quote: ordered, note: '' });
    keepRef.current = false;
    setPos(null);
    selRef.current = [];
    setPicked([]);
    clearHighlight();
    window.getSelection()?.removeAllRanges();
    setNote((BOOKMARK_TEXTS[language] ?? BOOKMARK_TEXTS.de).saved);
    window.setTimeout(() => setNote(''), 2200);
  };

  const share = async () => {
    // Propozitiile alese, in ordinea din articol.
    const ordered = selRef.current.length
      ? [...selRef.current].sort((a, b) => a.range.compareBoundaryPoints(Range.START_TO_START, b.range)).map((s) => s.text).join(' ')
      : pos?.text;
    if (!ordered) return;
    keepRef.current = true;
    const result = await shareVerseImage({
      text: ordered,
      imageUrl,
      url: window.location.href,
      title: title ?? 'RADIKAL.',
    });
    keepRef.current = false;
    setPos(null);
    selRef.current = [];
    setPicked([]);
    clearHighlight();
    window.getSelection()?.removeAllRanges();
    if (result === 'downloaded') {
      setNote(IMAGE_SAVED[language] ?? IMAGE_SAVED.de);
      window.setTimeout(() => setNote(''), 2200);
    }
  };

  return createPortal(
    <>
      {(pos || picked.length > 0) && (
        <div
          className="fixed z-[9000] flex -translate-x-1/2 items-center gap-2"
          style={picked.length > 0 ? { left: '50%', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 96px)' } : { left: pos!.x, top: pos!.y }}
          data-no-share
        >
          {canShare && (
            <button
              type="button"
              // Pastram selectia/colorarea cand se apasa butonul.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => void share()}
              className="btn-solid rounded-full bg-black px-4 py-2 text-sm font-semibold text-white shadow-xl ring-1 ring-white/20 active:scale-95 dark:bg-white dark:text-black dark:ring-black/10"
              data-no-share
            >
              {LABEL[language] ?? LABEL.de}
              {picked.length > 1 ? ` (${picked.length})` : ''}
            </button>
          )}
          {ui.bookmarks && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={bookmark}
              aria-label={(BOOKMARK_TEXTS[language] ?? BOOKMARK_TEXTS.de).menu}
              title={(BOOKMARK_TEXTS[language] ?? BOOKMARK_TEXTS.de).menu}
              data-testid="bookmark-pick"
              className="btn-solid flex h-10 w-10 items-center justify-center rounded-full bg-black text-white shadow-xl ring-1 ring-white/20 active:scale-95 dark:bg-white dark:text-black dark:ring-black/10"
              style={{ minHeight: 0, minWidth: 0 }}
              data-no-share
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
              </svg>
            </button>
          )}
        </div>
      )}
      {note && (
        <div className="fixed bottom-28 left-1/2 z-[9000] -translate-x-1/2 rounded-full bg-black px-4 py-2 text-sm text-white shadow-xl dark:bg-white dark:text-black">
          {note}
        </div>
      )}
    </>,
    document.body,
  );
}
