'use client';

// Admin: ce SQL din proiect mai trebuie rulat in Supabase. Fiecare verificare doar citeste (select ... limit 1), nu schimba nimic.

import React, { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

type Status = 'ok' | 'missing' | 'unknown' | 'checking';

interface Check {
  id: string;
  title: string;
  /** Ce nu merge pana nu e rulat. */
  effect: string;
  file: string;
  table: string;
  column?: string;
  /** SQL scurt, care se poate copia direct (fisierele lungi se ruleaza din folderul proiectului). */
  sql?: string;
}

const CHECKS: Check[] = [
  {
    id: 'sort',
    title: 'Ordinea mărturiilor în capitol',
    effect: 'Fără el, butoanele ▲▼ din admin nu salvează ordinea mărturiilor.',
    file: 'STEP_201226_ORDINE_MARTURII.sql',
    table: 'testimonies',
    column: 'sort_order',
    sql: 'alter table public.testimonies add column if not exists sort_order integer;',
  },
  {
    id: 'scripts',
    title: 'Text pentru voce (editor)',
    effect: 'Fără el, nu se pot salva textele corectate pe care le citește vocea.',
    file: 'STEP_181226_AUDIO_SCRIPTS.sql',
    table: 'audio_scripts',
  },
  {
    id: 'published',
    title: 'Data publicării pentru notificări',
    effect: 'Fără el, o ciornă publicată mai târziu poate să nu primească notificare (se folosește data creării).',
    file: 'STEP_201226_PUSH_PUBLISHED_AT.sql',
    table: 'blog_posts',
    column: 'published_at',
  },
  {
    id: 'duration',
    title: 'Durata audio salvată',
    effect: 'Fără coloană, durata din player rămâne estimată (cu „~”) și la audio nou.',
    file: 'STEP_2208002_BLOG_AUDIO.sql',
    table: 'blog_audio',
    column: 'duration',
  },
  {
    id: 'push',
    title: 'Abonări la notificări (push)',
    effect: 'Fără tabel, nimeni nu se poate abona la notificări.',
    file: 'STEP_261026A_PUSH.sql',
    table: 'push_subscriptions',
  },
];

const MISSING = new Set(['42703', 'PGRST204', '42P01', 'PGRST205', 'PGRST200']);

async function probe(c: Check): Promise<Status> {
  try {
    const { error } = await createClient().from(c.table).select(c.column ?? '*').limit(1);
    if (!error) return 'ok';
    if (MISSING.has(error.code ?? '') || /does not exist|schema cache|Could not find/i.test(error.message)) return 'missing';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export default function DbStatusAdmin() {
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [copied, setCopied] = useState('');

  const run = useCallback(async () => {
    setStatus(Object.fromEntries(CHECKS.map((c) => [c.id, 'checking' as Status])));
    const out = await Promise.all(CHECKS.map(async (c) => [c.id, await probe(c)] as const));
    setStatus(Object.fromEntries(out));
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  const missing = CHECKS.filter((c) => status[c.id] === 'missing').length;

  const copy = async (c: Check) => {
    if (!c.sql) return;
    try {
      await navigator.clipboard.writeText(c.sql);
      setCopied(c.id);
      window.setTimeout(() => setCopied(''), 1800);
    } catch {
      /* clipboard indisponibil */
    }
  };

  return (
    <div className="space-y-3" data-testid="db-status">
      <p className="text-xs text-black/60 dark:text-white/60">
        {missing > 0 ? `${missing} din ${CHECKS.length} de rulat.` : 'Tot ce se poate verifica automat e la zi.'} SQL-urile se rulează în Supabase → SQL Editor, din fișierele din folderul proiectului (nu se pun pe GitHub). Se pot rula oricând, de mai multe ori.
      </p>
      <ul className="space-y-2">
        {CHECKS.map((c) => {
          const s = status[c.id] ?? 'checking';
          return (
            <li key={c.id} className="rounded-xl border border-black/10 p-3 dark:border-white/15">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 text-sm font-semibold text-black dark:text-white">{c.title}</p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    s === 'ok'
                      ? 'bg-green-500/15 text-green-700 dark:text-green-300'
                      : s === 'missing'
                        ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                        : 'bg-black/10 text-black/60 dark:bg-white/10 dark:text-white/60'
                  }`}
                >
                  {s === 'ok' ? 'Rulat ✓' : s === 'missing' ? 'De rulat' : s === 'checking' ? 'Se verifică…' : 'Nu pot verifica'}
                </span>
              </div>
              <p className="mt-1 text-xs text-black/55 dark:text-white/55">{c.effect}</p>
              {s !== 'ok' && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <code className="rounded bg-black/[0.06] px-1.5 py-0.5 dark:bg-white/10">{c.file}</code>
                  {c.sql && (
                    <button type="button" onClick={() => void copy(c)} className="rounded-lg border border-black/15 px-2.5 py-1 font-medium dark:border-white/20" style={{ minHeight: 0 }}>
                      {copied === c.id ? 'Copiat ✓' : 'Copiază SQL-ul'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-black/50 dark:text-white/50">
        Nu se pot verifica de aici: <code>STEP_181226B_ORDINE_SUPABASE.sql</code> și <code>STEP_181226C_ORDINE_STERGERE.sql</code> (vederile „ordine” din Supabase, ca să vezi ordonat bloguri, mărturii și audio).
      </p>
      <button type="button" onClick={() => void run()} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-semibold dark:border-white/20" style={{ minHeight: 0 }}>
        Verifică din nou
      </button>
      <AudioLog />
    </div>
  );
}

/** Ultimele evenimente audio de pe ACEST telefon (pornit / pauza / blocat...): ajuta cand ceva se opreste cu ecranul blocat. */
function AudioLog() {
  const [lines, setLines] = useState<string[] | null>(null);
  const read = () => {
    try {
      setLines(JSON.parse(localStorage.getItem('radikalAudioLog') || '[]') as string[]);
    } catch {
      setLines([]);
    }
  };
  return (
    <div className="mt-2 rounded-xl border border-black/10 p-3 dark:border-white/15">
      <p className="text-sm font-semibold text-black dark:text-white">Jurnal player (pe acest telefon)</p>
      <p className="mt-1 text-xs text-black/55 dark:text-white/55">Ultimele 120 de evenimente audio: când a pornit o piesă, când s-a oprit, dacă ecranul era blocat. Dacă iar se oprește singur, deschide-l aici și trimite-mi textul.</p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <button type="button" onClick={read} className="rounded-lg border border-black/15 px-3 py-1.5 font-semibold dark:border-white/20" style={{ minHeight: 0 }}>
          Arată jurnalul
        </button>
        {lines && lines.length > 0 && (
          <>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(lines.join('\n'))} className="rounded-lg border border-black/15 px-3 py-1.5 font-semibold dark:border-white/20" style={{ minHeight: 0 }}>
              Copiază
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('radikalAudioLog');
                setLines([]);
              }}
              className="rounded-lg border border-black/15 px-3 py-1.5 dark:border-white/20"
              style={{ minHeight: 0 }}
            >
              Șterge
            </button>
          </>
        )}
      </div>
      {lines && (
        <pre data-no-translate className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-black/[0.05] p-2 text-[10px] leading-snug dark:bg-white/10">
          {lines.length ? lines.join('\n') : 'Gol.'}
        </pre>
      )}
    </div>
  );
}
