'use client';

// Cat dureaza fiecare piesa (si, adunat, un capitol sau o rubrica), pentru fereastra playerului mic.

import { useEffect, useMemo, useState } from 'react';

export interface Dur {
  s: number;
  approx: boolean;
}

const cache = new Map<string, Dur>();
const inflight = new Map<string, Promise<void>>();

/** Durata pe slug-ul audio (ex. `m-prolog`), in limba data. Cererea se face o singura data pentru ce lipseste. */
export function useDurations(slugs: string[], lang: string): Record<string, Dur> {
  const key = slugs.join(',');
  const [, bump] = useState(0);

  useEffect(() => {
    const missing = slugs.filter((s) => !cache.has(`${lang}:${s}`));
    if (missing.length === 0) return;
    let alive = true;
    const run = async (chunk: string[]) => {
      const id = `${lang}:${chunk.join(',')}`;
      if (!inflight.has(id)) {
        inflight.set(
          id,
          fetch(`/api/blog-audio?slugs=${encodeURIComponent(chunk.join(','))}&language=${lang}`)
            .then((r) => r.json())
            .then((d: { durations?: Record<string, Dur> }) => {
              for (const [slug, v] of Object.entries(d.durations ?? {})) cache.set(`${lang}:${slug}`, v);
            })
            .catch(() => {})
            .finally(() => inflight.delete(id)),
        );
      }
      await inflight.get(id);
    };
    void (async () => {
      for (let i = 0; i < missing.length; i += 100) await run(missing.slice(i, i + 100));
      if (alive) bump((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lang]);

  return useMemo(() => {
    const out: Record<string, Dur> = {};
    for (const s of slugs) {
      const v = cache.get(`${lang}:${s}`);
      if (v) out[s] = v;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lang, cache.size]);
}

/** 125 s -> „2 Min.”; 3900 s -> „1 h 5 min”. Fara „~” cand durata e exacta. */
export function fmtDuration(seconds: number, approx = false, lang = 'de'): string {
  const min = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(min / 60);
  const m = min % 60;
  const unit = lang === 'ru' ? 'мин' : lang === 'de' ? 'Min.' : 'min';
  const hour = lang === 'ru' ? 'ч' : 'h';
  const text = h > 0 ? `${h} ${hour}${m ? ` ${m} ${unit}` : ''}` : `${min} ${unit}`;
  return `${approx ? '~' : ''}${text}`;
}

export function sumDurations(slugs: string[], map: Record<string, Dur>): Dur | null {
  let s = 0;
  let approx = false;
  let any = false;
  for (const slug of slugs) {
    const d = map[slug];
    if (!d) continue;
    any = true;
    s += d.s;
    if (d.approx) approx = true;
  }
  // Daca lipsesc unele piese, totalul e doar o estimare.
  const missing = slugs.some((x) => !map[x]);
  return any ? { s, approx: approx || missing } : null;
}
