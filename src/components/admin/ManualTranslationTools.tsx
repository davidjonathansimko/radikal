'use client';

// Sub „Traducerea scrisă de tine": generezi traducerea cu DeepL (o poți edita apoi) și înlocuiești cuvinte (Ștefan -> Stephen).

import React, { useState } from 'react';
import { deeplTranslate } from '@/lib/adminTranslate';
import WordReplace from '@/components/admin/WordReplace';

interface Fields {
  title: string;
  excerpt: string;
  content: string;
}

interface Props {
  /** Limba deschisa acum (ro / de / en / ru). */
  code: string;
  langName: string;
  /** Textul original, in romana. */
  source: Fields;
  value: Fields;
  onChange: (next: Fields) => void;
  onNote: (kind: 'ok' | 'err', text: string) => void;
}

export default function ManualTranslationTools({ code, langName, source, value, onChange, onNote }: Props) {
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    if (!source.title.trim() && !source.content.trim()) {
      onNote('err', 'Scrie întâi titlul și textul în română, apoi generează traducerea.');
      return;
    }
    const filled = value.title.trim() || value.excerpt.trim() || value.content.trim();
    if (filled && !window.confirm(`Traducerea ${langName} scrisă de tine se înlocuiește cu cea de la DeepL. Continui?`)) return;
    setBusy(true);
    try {
      const [title, excerpt, content] = await deeplTranslate([source.title, source.excerpt, source.content], code, 'ro');
      onChange({ title, excerpt, content });
      onNote('ok', `Traducerea DeepL (${langName}) e în câmpuri. Citește-o, corect-o dacă vrei, apoi salvează: se folosește exact textul tău.`);
    } catch (e) {
      onNote('err', e instanceof Error ? e.message : 'Traducerea nu a mers.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {code !== 'ro' && (
        <div>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy}
            className="rounded-lg border border-black/20 px-3 py-2 text-sm font-medium text-black transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/25 dark:text-white dark:hover:bg-white/10"
            style={{ minHeight: 0 }}
          >
            {busy ? 'Se traduce…' : `Generează traducerea cu DeepL (${langName})`}
          </button>
          <p className="mt-1 text-xs text-black/50 dark:text-white/50">Costă o traducere DeepL, o singură dată. Apoi poți edita textul liber; se salvează odată cu mărturia.</p>
        </div>
      )}
      <WordReplace text={value.content} onText={(content) => onChange({ ...value, content })} langName={langName} />
    </div>
  );
}
