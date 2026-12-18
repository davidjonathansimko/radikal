'use client';

// „Text pentru voce": înainte de „Generează audio" vezi și corectezi exact ce va citi vocea, pe fiecare limbă.
//   • traducerea DeepL o generezi tu, la cerere, și o poți edita;
//   • cuvintele se pot înlocui (Ștefan -> Stephen), iar regula se ține minte;
//   • pui pauze acolo unde vrei ([pauză], [pauză lungă]); un rând gol între paragrafe e pauză lungă automat;
//   • „-" între cuvinte nu mai e citit „minus" (devine o mică pauză).
// Nimic din ce scrii aici nu apare pe site: cititorii văd textul articolului, neschimbat.

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { deeplTranslate } from '@/lib/adminTranslate';
import { loadScripts, saveScript, deleteScript } from '@/lib/audioScripts';
import { PAUSE_LONG_TAG, PAUSE_SHORT_TAG } from '@/lib/speechText';
import { applyGlossary, countPauseMarks, insertAt, scriptFromContent, withoutPauseMarks, type GlossaryRule } from '@/lib/voiceScript';
import WordReplace from '@/components/admin/WordReplace';

const LANGS: { code: string; name: string }[] = [
  { code: 'ro', name: 'Română' },
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
];

const MISSING = /does not exist|schema cache|Could not find/i;
const MISSING_MSG = 'Tabelul `audio_scripts` nu există: rulează STEP_181226_AUDIO_SCRIPTS.sql în Supabase.';

export interface VoiceScriptHandle {
  /** Salveaza ce e modificat. Intoarce un mesaj de eroare, sau null daca totul e salvat. */
  saveAll: () => Promise<string | null>;
}

interface Props {
  slug: string;
  /** Textul articolului, asa cum a fost scris (limba sursa). */
  sourceText: string;
  sourceLanguage?: string;
  /** Traducerile scrise de tine in formular (daca exista), ca punct de plecare. */
  manual?: Partial<Record<string, string>>;
  /** Ce text se citeste, pe limbi (doar cele completate). */
  onChange: (scripts: Record<string, string>) => void;
  disabled?: boolean;
}

interface Entry {
  script: string;
  glossary: GlossaryRule[];
  /** Salvat in baza de date exact asa? */
  saved: string | null;
}

const EMPTY: Entry = { script: '', glossary: [], saved: null };

const VoiceScriptEditor = forwardRef<VoiceScriptHandle, Props>(function VoiceScriptEditor({ slug, sourceText, sourceLanguage = 'ro', manual, onChange, disabled }, ref) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [open, setOpen] = useState(sourceLanguage);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [missingTable, setMissingTable] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  const entry = (code: string): Entry => entries[code] ?? EMPTY;
  const cur = entry(open);
  const langName = LANGS.find((l) => l.code === open)?.name ?? open;

  useEffect(() => {
    let alive = true;
    if (!slug) return;
    void loadScripts(slug).then(({ scripts, missingTable: missing }) => {
      if (!alive) return;
      setMissingTable(missing);
      const next: Record<string, Entry> = {};
      for (const [code, s] of Object.entries(scripts)) next[code] = { script: s.script, glossary: s.glossary, saved: s.script };
      setEntries(next);
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  const texts = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [code, e] of Object.entries(entries)) if (e.script.trim()) out[code] = e.script;
    return out;
  }, [entries]);
  useEffect(() => onChange(texts), [texts, onChange]);

  const patch = useCallback((code: string, p: Partial<Entry>) => {
    setEntries((prev) => ({ ...prev, [code]: { ...(prev[code] ?? EMPTY), ...p } }));
  }, []);

  const saveCode = useCallback(
    async (code: string, e: Entry): Promise<string | null> => {
      if (!e.script.trim() && e.glossary.length === 0) {
        if (e.saved === null) return null;
        const bad = await deleteScript(slug, code);
        if (!bad) patch(code, { saved: null });
        return bad;
      }
      const bad = await saveScript(slug, { language: code, script: e.script, glossary: e.glossary });
      if (!bad) patch(code, { saved: e.script });
      return bad;
    },
    [slug, patch],
  );

  const dirty = (code: string) => {
    const e = entries[code];
    return Boolean(e) && e.script !== (e.saved ?? '');
  };

  useImperativeHandle(
    ref,
    () => ({
      saveAll: async () => {
        for (const [code, e] of Object.entries(entries)) {
          if (e.script === (e.saved ?? '')) continue;
          const bad = await saveCode(code, e);
          if (bad) return MISSING.test(bad) ? null : bad;
        }
        return null;
      },
    }),
    [entries, saveCode],
  );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Nu a mers.');
    } finally {
      setBusy(false);
    }
  };

  const fromArticle = () => {
    if (cur.script.trim() && !window.confirm('Textul de acum se înlocuiește cu textul articolului. Continui?')) return;
    patch(open, { script: scriptFromContent(sourceText) });
    setMsg('Am pus textul articolului. Adaugă pauze sau corectează ce vrei.');
  };

  const translate = () =>
    run(async () => {
      if (cur.script.trim() && !window.confirm(`Traducerea ${langName} de acum se înlocuiește cu una nouă de la DeepL. Continui?`)) return;
      const src = entry(sourceLanguage).script.trim() ? entry(sourceLanguage).script : scriptFromContent(sourceText);
      const base = withoutPauseMarks(src);
      if (!base.trim()) throw new Error('Nu e niciun text de tradus.');
      const [out] = await deeplTranslate([base], open, sourceLanguage);
      const { text, count } = applyGlossary(out, cur.glossary);
      patch(open, { script: text });
      setMsg(`Traducere DeepL gata${count ? `, cu ${count} înlocuiri ținute minte` : ''}. Citește-o și corectează ce nu-ți place.`);
    });

  const useManual = () => {
    const m = manual?.[open];
    if (!m?.trim()) return;
    if (cur.script.trim() && !window.confirm('Textul de acum se înlocuiește cu traducerea scrisă de tine în formular. Continui?')) return;
    patch(open, { script: scriptFromContent(m) });
    setMsg('Am pus traducerea scrisă de tine. Poți adăuga pauze.');
  };

  const addPause = (tag: string) => {
    const el = area.current;
    const pos = el ? el.selectionStart : cur.script.length;
    const next = insertAt(cur.script, pos, tag);
    patch(open, { script: next.text });
    window.requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const save = () =>
    run(async () => {
      const bad = await saveCode(open, cur);
      if (bad) throw new Error(MISSING.test(bad) ? MISSING_MSG : bad);
      setMsg('Salvat. La „Generează audio” se folosește acest text.');
    });

  const reset = () =>
    run(async () => {
      if (!window.confirm(`Ștergi textul tău pentru ${langName}? La generare revine la varianta automată (DeepL).`)) return;
      const bad = await deleteScript(slug, open);
      if (bad && !MISSING.test(bad)) throw new Error(bad);
      setEntries((prev) => ({ ...prev, [open]: EMPTY }));
      setMsg('Șters. Revine la varianta automată.');
    });

  const inputCls = 'rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-sm text-white placeholder-white/35 focus:outline-none focus:ring-2 focus:ring-white/30';
  const smallBtn = 'rounded-lg border border-white/25 px-3 py-1.5 text-xs text-white transition-colors hover:bg-white/10 disabled:opacity-50';
  const pauses = countPauseMarks(cur.script);
  const hasOwn = (code: string) => Boolean(entries[code]?.script.trim());

  return (
    <details className="mb-3 rounded-lg border border-white/15 bg-white/5" data-testid="voice-script">
      <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
        ✏️ Text pentru voce — editezi traducerea, pui pauze, înlocuiești cuvinte
        {Object.keys(texts).length > 0 && <span className="ml-2 text-xs font-normal text-emerald-300">({Object.keys(texts).map((c) => c.toUpperCase()).join(', ')} cu text propriu)</span>}
      </summary>

      <div className="space-y-3 p-3 pt-0">
        <p className="text-[11px] leading-relaxed text-white/60">
          Aici vezi exact ce va citi vocea și poți corecta înainte de „Generează audio”. Dacă nu scrii nimic într-o limbă, rămâne ca până acum (traduce DeepL singur). Nimic din ce scrii aici nu apare pe site.
        </p>
        {missingTable && (
          <p className="rounded border border-yellow-400/40 bg-yellow-500/10 px-2 py-1.5 text-[11px] text-yellow-200">
            Ca textul să se păstreze între sesiuni, rulează <code>STEP_181226_AUDIO_SCRIPTS.sql</code> în Supabase. Până atunci, textul merge pentru generarea de acum, dar nu se salvează.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setOpen(l.code);
                setMsg('');
                setErr('');
              }}
              className={`rounded-full border px-3 py-1.5 text-xs ${open === l.code ? 'border-transparent bg-white text-black' : 'border-white/20 text-white/70 hover:bg-white/10'}`}
              style={{ minHeight: 0 }}
            >
              {l.name}
              {hasOwn(l.code) ? ' •' : ''}
              {dirty(l.code) ? ' *' : ''}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {open === sourceLanguage ? (
            <button type="button" onClick={fromArticle} disabled={busy || disabled} className={smallBtn} style={{ minHeight: 0 }}>
              Încarcă textul articolului
            </button>
          ) : (
            <>
              <button type="button" onClick={() => void translate()} disabled={busy || disabled} className={smallBtn} style={{ minHeight: 0 }}>
                {busy ? 'Se traduce…' : `Generează traducerea cu DeepL (${langName})`}
              </button>
              {manual?.[open]?.trim() && (
                <button type="button" onClick={useManual} disabled={busy} className={smallBtn} style={{ minHeight: 0 }}>
                  Folosește traducerea scrisă de mine
                </button>
              )}
            </>
          )}
        </div>

        <textarea
          ref={area}
          value={cur.script}
          onChange={(e) => patch(open, { script: e.target.value })}
          rows={14}
          disabled={disabled}
          placeholder={
            open === sourceLanguage
              ? 'Gol = se citește textul articolului, ca până acum. Apasă „Încarcă textul articolului” ca să-l poți corecta și să pui pauze.'
              : 'Gol = DeepL traduce automat la generare. Apasă „Generează traducerea cu DeepL” ca să o vezi și să o corectezi.'
          }
          className={`w-full leading-relaxed ${inputCls}`}
          aria-label={`Text pentru voce, ${langName}`}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => addPause(PAUSE_SHORT_TAG)} className={smallBtn} style={{ minHeight: 0 }} title="Pune o pauză scurtă la cursor">
            + Pauză scurtă
          </button>
          <button type="button" onClick={() => addPause(PAUSE_LONG_TAG)} className={smallBtn} style={{ minHeight: 0 }} title="Pune o pauză lungă la cursor">
            + Pauză lungă
          </button>
          <span className="text-[11px] text-white/50">
            {cur.script.length.toLocaleString('ro-RO')} caractere · {pauses} {pauses === 1 ? 'pauză pusă' : 'pauze puse'} de tine
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-white/50">
          Un rând gol între paragrafe = pauză lungă, automat. Pentru o pauză în plus, apasă butonul în locul dorit (apare ca <code>{PAUSE_SHORT_TAG}</code> / <code>{PAUSE_LONG_TAG}</code>). O liniuță între cuvinte („acesta - acela”) devine pauză, nu „minus”.
        </p>

        <WordReplace
          tone="dark"
          text={cur.script}
          langName={langName}
          onText={(t) => patch(open, { script: t })}
          onRemember={(rule) => patch(open, { glossary: [...cur.glossary.filter((g) => g.from.toLowerCase() !== rule.from.toLowerCase()), rule] })}
        />

        {cur.glossary.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/50">Înlocuiri ținute minte ({langName})</p>
            <ul className="flex flex-wrap gap-1.5">
              {cur.glossary.map((g) => (
                <li key={g.from} className="flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 text-xs text-white/80">
                  {g.from} → {g.to}
                  <button type="button" aria-label={`Șterge regula ${g.from}`} onClick={() => patch(open, { glossary: cur.glossary.filter((x) => x.from !== g.from) })} className="px-1 text-white/50 hover:text-white" style={{ minHeight: 0, minWidth: 0 }}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-white/40">Se aplică singure la următoarea traducere DeepL. Se salvează odată cu textul.</p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <button type="button" onClick={() => void save()} disabled={busy || disabled} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black transition-opacity hover:opacity-80 disabled:opacity-50" style={{ minHeight: 0 }}>
            Salvează textul
          </button>
          <button type="button" onClick={() => void reset()} disabled={busy || disabled || (!cur.script && cur.glossary.length === 0 && cur.saved === null)} className={smallBtn} style={{ minHeight: 0 }}>
            Șterge textul meu (revine la automat)
          </button>
        </div>
        {msg && (
          <p className="text-xs text-emerald-300" role="status">
            {msg}
          </p>
        )}
        {err && (
          <p className="text-xs text-red-300" role="alert">
            {err}
          </p>
        )}
        {sourceLanguage === open && <p className="text-[11px] text-white/40">La articolele dinamice (cu cuvintele evidențiate), păstrează cuvintele textului; corectările de formă (pauze, liniuțe) sunt în regulă.</p>}
      </div>
    </details>
  );
});

export default VoiceScriptEditor;
