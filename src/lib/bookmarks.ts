'use client';

// „Meine Stellen": pasaje marcate de cititor, cu o nota privata. Totul ramane pe telefonul lui (localStorage), fara cont.

import { useCallback, useEffect, useState } from 'react';

const KEY = 'radikalBookmarks';
const EVENT = 'radikal-bookmarks';
const MAX = 300;

export interface Bookmark {
  id: string;
  /** Pagina de unde vine pasajul (cale, fara domeniu). */
  href: string;
  title: string;
  quote: string;
  note: string;
  at: number;
}

export function readBookmarks(): Bookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((b): b is Bookmark => b && typeof b.id === 'string' && typeof b.quote === 'string') : [];
  } catch {
    return [];
  }
}

function write(list: Bookmark[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* fila privata */
  }
}

/** Salveaza un pasaj (cele mai noi primele). Acelasi text din aceeasi pagina nu se dubleaza. */
export function addBookmark(b: Omit<Bookmark, 'id' | 'at'>): Bookmark {
  const list = readBookmarks();
  const same = list.find((x) => x.href === b.href && x.quote === b.quote);
  if (same) {
    const updated = { ...same, note: b.note || same.note };
    write(list.map((x) => (x.id === same.id ? updated : x)));
    return updated;
  }
  const created: Bookmark = { ...b, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now() };
  write([created, ...list]);
  return created;
}

export function updateBookmarkNote(id: string, note: string): void {
  write(readBookmarks().map((x) => (x.id === id ? { ...x, note: note.slice(0, 1000) } : x)));
}

export function removeBookmark(id: string): void {
  write(readBookmarks().filter((x) => x.id !== id));
}

export function useBookmarks(): Bookmark[] {
  const [list, setList] = useState<Bookmark[]>([]);
  const sync = useCallback(() => setList(readBookmarks()), []);
  useEffect(() => {
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [sync]);
  return list;
}

/** Paginile in care se poate marca un pasaj: articole, mărturii, devotiuni. */
export function isReadablePath(pathname: string): boolean {
  return /^\/(blogs|marturii\/m|andacht|copii)\/[^/]+/.test(pathname);
}

export const BOOKMARK_TEXTS: Record<string, { menu: string; save: string; cancel: string; notePh: string; saved: string; title: string; empty: string; remove: string; open: string; off: string; hint: string }> = {
  de: { menu: 'Meine Stellen', save: 'Speichern', cancel: 'Abbrechen', notePh: 'Notiz (optional)', saved: 'In „Meine Stellen“ gespeichert', title: 'Meine Stellen', empty: 'Noch nichts gemerkt. Markiere beim Lesen einen Satz und tippe auf das Lesezeichen.', remove: 'Entfernen', open: 'Zur Seite', off: 'Diese Funktion ist gerade nicht aktiv.', hint: 'Nur auf diesem Gerät gespeichert.' },
  en: { menu: 'My passages', save: 'Save', cancel: 'Cancel', notePh: 'Note (optional)', saved: 'Saved to “My passages”', title: 'My passages', empty: 'Nothing saved yet. While reading, select a sentence and tap the bookmark.', remove: 'Remove', open: 'Open page', off: 'This feature is not active right now.', hint: 'Saved only on this device.' },
  ro: { menu: 'Pasajele mele', save: 'Salvează', cancel: 'Renunță', notePh: 'Notă (opțional)', saved: 'Salvat în „Pasajele mele”', title: 'Pasajele mele', empty: 'Încă nimic salvat. Când citești, selectează o propoziție și atinge semnul de carte.', remove: 'Șterge', open: 'Deschide pagina', off: 'Funcția nu este activă acum.', hint: 'Se păstrează doar pe acest telefon.' },
  ru: { menu: 'Мои места', save: 'Сохранить', cancel: 'Отмена', notePh: 'Заметка (необязательно)', saved: 'Сохранено в «Мои места»', title: 'Мои места', empty: 'Пока ничего нет. При чтении выделите предложение и нажмите на закладку.', remove: 'Удалить', open: 'Открыть страницу', off: 'Функция сейчас не активна.', hint: 'Хранится только на этом устройстве.' },
};
