'use client';

// „Înlocuiește un cuvânt": scrii cuvântul din text și cum vrei să apară (de ex. Ștefan -> Stephen);
// se schimbă peste tot în textul acesta, fără să atingă bucăți din alte cuvinte.

import React, { useState } from 'react';
import { replaceWord, type GlossaryRule } from '@/lib/voiceScript';

interface Props {
  text: string;
  onText: (next: string) => void;
  /** Numele limbii, pentru eticheta („Cum să apară în English"). */
  langName: string;
  /** Daca exista, apare bifa „Ține minte"; regula se reaplica singura la urmatoarea traducere. */
  onRemember?: (rule: GlossaryRule) => void;
  /** Aspect: `dark` = panou intunecat (audio), `auto` = urmeaza tema paginii. */
  tone?: 'dark' | 'auto';
  /** Dupa o inlocuire reusita (de ex. ca sa aplici aceeasi schimbare si in alt text). */
  onReplaced?: (rule: GlossaryRule) => void;
}

export default function WordReplace({ text, onText, langName, onRemember, tone = 'auto', onReplaced }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [remember, setRemember] = useState(true);
  const [msg, setMsg] = useState('');

  const input =
    tone === 'dark'
      ? 'w-full rounded-lg border border-white/25 bg-[#111] px-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/30'
      : 'w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm text-black placeholder-black/35 focus:outline-none focus:ring-2 focus:ring-black/20 dark:border-white/20 dark:bg-black dark:text-white dark:placeholder-white/35';
  const label = tone === 'dark' ? 'text-white/70' : 'text-black/60 dark:text-white/60';

  const run = () => {
    if (!from.trim() || !to.trim()) {
      setMsg('Scrie cuvântul și cum vrei să apară.');
      return;
    }
    const res = replaceWord(text, from, to);
    if (res.count === 0) {
      setMsg(`Nu am găsit „${from.trim()}” în text.`);
      return;
    }
    onText(res.text);
    onReplaced?.({ from: from.trim(), to: to.trim() });
    if (remember) onRemember?.({ from: from.trim(), to: to.trim() });
    setMsg(`Înlocuit de ${res.count} ${res.count === 1 ? 'dată' : 'ori'}: „${from.trim()}” → „${to.trim()}”.`);
    setFrom('');
    setTo('');
  };

  return (
    <div>
      <p className={`mb-1 text-xs font-semibold uppercase tracking-wide ${label}`}>Înlocuiește un cuvânt în tot textul</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Cuvântul din text (ex. Ștefan)" className={input} aria-label="Cuvântul din text" />
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              run();
            }
          }}
          placeholder={`Cum să apară în ${langName} (ex. Stephen)`}
          className={input}
          aria-label={`Cum să apară în ${langName}`}
        />
        <button
          type="button"
          onClick={run}
          className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${tone === 'dark' ? 'border-white/25 text-white hover:bg-white/10' : 'border-black/20 text-black hover:bg-black/5 dark:border-white/25 dark:text-white dark:hover:bg-white/10'}`}
          style={{ minHeight: 0 }}
        >
          Înlocuiește
        </button>
      </div>
      {onRemember && (
        <label className={`mt-1.5 flex items-center gap-2 text-xs ${label}`}>
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Ține minte: dacă traduc din nou cu DeepL, schimbarea se face singură
        </label>
      )}
      {msg && (
        <p className={`mt-1.5 text-xs ${tone === 'dark' ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-300'}`} role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
