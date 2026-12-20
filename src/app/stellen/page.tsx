'use client';

// „Meine Stellen": lista pasajelor marcate de cititor, cu nota lui. Doar pe acest telefon. Se ajunge aici din meniul „Mehr".

import React, { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useUiSettings } from '@/lib/uiSettings';
import { BOOKMARK_TEXTS, removeBookmark, updateBookmarkNote, useBookmarks, type Bookmark } from '@/lib/bookmarks';

function Item({ b, t }: { b: Bookmark; t: (typeof BOOKMARK_TEXTS)['de'] }) {
  const [note, setNote] = useState(b.note);
  return (
    <li className="rounded-2xl border border-black/10 p-4 dark:border-white/15" data-testid="bookmark-item">
      <Link href={b.href} className="block text-xs font-semibold uppercase tracking-[0.14em] text-black/55 dark:text-white/55">
        {b.title}
      </Link>
      <blockquote className="mt-2 border-l-2 border-black/25 pl-3 font-verse text-[1.05rem] italic leading-snug text-black dark:border-white/30 dark:text-white">{b.quote}</blockquote>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note !== b.note && updateBookmarkNote(b.id, note)}
        placeholder={t.notePh}
        rows={note.length > 60 ? 3 : 2}
        maxLength={1000}
        className="mt-3 w-full resize-none rounded-lg border border-black/10 bg-transparent p-2 text-sm text-black placeholder:text-black/40 dark:border-white/15 dark:text-white dark:placeholder:text-white/40"
      />
      <div className="mt-2 flex items-center justify-between text-xs text-black/50 dark:text-white/50">
        <Link href={b.href} className="underline underline-offset-2">
          {t.open}
        </Link>
        <button type="button" onClick={() => removeBookmark(b.id)} className="underline underline-offset-2" style={{ minHeight: 0 }}>
          {t.remove}
        </button>
      </div>
    </li>
  );
}

export default function StellenPage() {
  const { language } = useLanguage();
  const t = BOOKMARK_TEXTS[language] ?? BOOKMARK_TEXTS.de;
  const ui = useUiSettings();
  const list = useBookmarks();

  return (
    <main className="mx-auto w-full max-w-xl px-5 pb-40 pt-20">
      <h1 className="font-cinzel text-2xl font-semibold uppercase tracking-[0.12em] text-black dark:text-white">{t.title}</h1>
      <p className="mt-1 text-xs text-black/50 dark:text-white/50">{t.hint}</p>
      {!ui.bookmarks ? (
        <p className="mt-8 text-sm text-black/60 dark:text-white/60">{t.off}</p>
      ) : list.length === 0 ? (
        <p className="mt-8 text-sm text-black/60 dark:text-white/60">{t.empty}</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {list.map((b) => (
            <Item key={b.id} b={b} t={t} />
          ))}
        </ul>
      )}
    </main>
  );
}
