'use client';

// Timpul de citire, discret, langa data: un ceas monocrom si „5 Min.". Se calculeaza din text, doar pentru randurile
// care ajung in ecran, in grupuri mici, si ramane in memorie (si in telefon) ca sa nu se incarce a doua oara.

import React, { useEffect, useRef, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { calculateReadingTime, getShortReadingTime } from '@/utils/readingTime';

export type ReadTimeTable = 'blog_posts' | 'testimonies';

const LS_KEY = 'radikalReadMinutes';
const BATCH = 12;
const minutes = new Map<string, number>();
const listeners = new Map<string, Set<() => void>>();
const queue = new Map<ReadTimeTable, Set<string>>();
const asked = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let restored = false;

function restore() {
  if (restored || typeof window === 'undefined') return;
  restored = true;
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || '{}') as Record<string, number>;
    Object.entries(raw).forEach(([k, v]) => typeof v === 'number' && minutes.set(k, v));
  } catch {
    /* ignorat */
  }
}

function persist() {
  try {
    const entries = Array.from(minutes.entries()).slice(-600);
    localStorage.setItem(LS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* ignorat */
  }
}

function notify(key: string) {
  listeners.get(key)?.forEach((fn) => fn());
}

async function flush() {
  timer = null;
  const sb = getSupabaseClient();
  for (const [table, ids] of Array.from(queue.entries())) {
    queue.delete(table);
    const list = Array.from(ids);
    for (let i = 0; i < list.length; i += BATCH) {
      const part = list.slice(i, i + BATCH);
      try {
        const res = await sb.from(table).select('id, content').in('id', part);
        if (res.error) continue;
        for (const row of (res.data ?? []) as unknown as { id: string; content?: string | null }[]) {
          const key = `${table}:${row.id}`;
          minutes.set(key, calculateReadingTime(row.content || '', 'de').minutes);
          notify(key);
        }
        persist();
      } catch {
        /* ignorat: timpul pur si simplu nu apare */
      }
    }
  }
}

function want(table: ReadTimeTable, id: string) {
  const key = `${table}:${id}`;
  if (minutes.has(key) || asked.has(key)) return;
  asked.add(key);
  if (!queue.has(table)) queue.set(table, new Set());
  queue.get(table)!.add(id);
  if (!timer) timer = setTimeout(() => void flush(), 80);
}

interface Props {
  table: ReadTimeTable;
  id: string;
  lang: string;
  /** Culoarea textului; trebuie pusa si pe span-urile din interior (regula globala a temei luminoase). */
  color?: string;
  className?: string;
}

export default function ReadTime({ table, id, lang, color = 'text-black/45 dark:text-white/45', className = '' }: Props) {
  const key = `${table}:${id}`;
  const ref = useRef<HTMLSpanElement>(null);
  const [value, setValue] = useState<number | null>(() => {
    restore();
    return minutes.get(key) ?? null;
  });

  useEffect(() => {
    restore();
    const update = () => setValue(minutes.get(key) ?? null);
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(update);
    update();
    const el = ref.current;
    let io: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            want(table, id);
            io?.disconnect();
          }
        },
        { rootMargin: '300px 0px' },
      );
      io.observe(el);
    } else {
      want(table, id);
    }
    return () => {
      io?.disconnect();
      listeners.get(key)?.delete(update);
    };
  }, [key, table, id]);

  return (
    <span ref={ref} className={`inline-flex items-center gap-1 whitespace-nowrap ${color} ${className}`} data-testid="read-time">
      {value !== null && value > 0 && (
        <>
          <svg className="h-[0.95em] w-[0.95em] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </svg>
          <span className={color}>{getShortReadingTime(value, lang)}</span>
        </>
      )}
    </span>
  );
}
