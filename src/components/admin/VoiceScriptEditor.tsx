'use client';

// „Traducere și text pentru voce" — un singur text de la DeepL, folosit la ambele:
//   1. Traducerea pentru cititori: aceeași pe care o văd ei pe site (`translation_cache`). Dacă există, o vezi aici și o poți
//      corecta („părinte" -> „tata"); dacă nu există, o generezi o singură dată cu DeepL (cititorii o primesc și ei).
//   2. Textul pentru voce: o COPIE a traducerii, doar pentru audio. Aici pui pauze (cu durata aleasă de tine), înlocuiești
//      cuvinte și corectezi rostirea. Nimic din ce faci la pasul 2 nu apare pe site.
// DeepL nu se mai cheamă a doua oară pentru același text: pasul 2 pornește din textul de la pasul 1.

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { deeplTranslate } from '@/lib/adminTranslate';
import { loadScripts, saveScript, deleteScript } from '@/lib/audioScripts';
import { fetchReaderTranslations, saveReaderTranslation, deleteReaderTranslation } from '@/lib/translationCache';
import { PAUSE_LONG_TAG, PAUSE_SHORT_TAG, PAUSE_MAX_S, PAUSE_MIN_S, pauseTag } from '@/lib/speechText';
import { applyGlossary, countPauseMarks, insertAt, replaceWord, scriptFromContent, withoutPauseMarks, type GlossaryRule } from '@/lib/voiceScript';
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
  /** Textul articolului, exact cum e salvat (limba sursa). Cheia traducerii pentru cititori. */
  sourceText: string;
  sourceLanguage?: string;
  /** Traducerile scrise de tine in formular (daca exista): cititorii le vad pe ele, deci de aici pornim. */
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

interface Reader {
  text: string;
  saved: string;
  origin: 'manual' | 'cache';
}

const EMPTY: Entry = { script: '', glossary: [], saved: null };
const plain = (s: string) => withoutPauseMarks(s).replace(/\s+/g, ' ').trim();

const VoiceScriptEditor = forwardRef<VoiceScriptHandle, Props>(function VoiceScriptEditor({ slug, sourceText, sourceLanguage = 'ro', manual, onChange, disabled }, ref) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [readers, setReaders] = useState<Record<string, Reader>>({});
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(sourceLanguage);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [missingTable, setMissingTable] = useState(false);
  const [customSec, setCustomSec] = useState('2');
  const area = useRef<HTMLTextAreaElement>(null);
  /** Limbile la care ai sters textul: nu se mai copiaza singur la loc. */
  const dismissed = useRef<Set<string>>(new Set());

  const isSource = open === sourceLanguage;
  const entry = (code: string): Entry => entries[code] ?? EMPTY;
  const cur = entry(open);
  const langName = LANGS.find((l) => l.code === open)?.name ?? open;
  const reader = readers[open];
  const base = isSource ? sourceText : reader?.text ?? '';
  const hasBase = Boolean(base.trim());

  // Ce exista deja: textele pentru voce (audio_scripts) si traducerile cititorilor (translation_cache).
  const loadAll = useCallback(async () => {
    setLoaded(false);
    const [{ scripts, missingTable: missing }, cached] = await Promise.all([
      loadScripts(slug),
      sourceText.trim() ? fetchReaderTranslations(sourceText, sourceLanguage).catch(() => ({})) : Promise.resolve({}),
    ]);
    setMissingTable(missing);
    const nextEntries: Record<string, Entry> = {};
    for (const [code, s] of Object.entries(scripts)) nextEntries[code] = { script: s.script, glossary: s.glossary, saved: s.script };
    setEntries(nextEntries);
    const nextReaders: Record<string, Reader> = {};
    for (const l of LANGS) {
      if (l.code === sourceLanguage) continue;
      const written = manual?.[l.code]?.trim();
      const found = (cached as Record<string, { text: string }>)[l.code]?.text;
      if (written) nextReaders[l.code] = { text: written, saved: written, origin: 'manual' };
      else if (found?.trim()) nextReaders[l.code] = { text: found, saved: found, origin: 'cache' };
    }
    setReaders(nextReaders);
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, sourceLanguage]);

  useEffect(() => {
    if (slug) void loadAll();
  }, [slug, loadAll]);

  const patch = useCallback((code: string, p: Partial<Entry>) => {
    setEntries((prev) => ({ ...prev, [code]: { ...(prev[code] ?? EMPTY), ...p } }));
  }, []);

  // Textul pentru voce porneste singur ca o copie a traducerii (fara DeepL).
  useEffect(() => {
    if (!loaded || !hasBase || dismissed.current.has(open)) return;
    const e = entries[open];
    if (e && (e.script.trim() || e.saved)) return;
    patch(open, { script: scriptFromContent(base) });
  }, [loaded, hasBase, open, base, entries, patch]);

  const baseOf = useCallback((code: string) => (code === sourceLanguage ? sourceText : readers[code]?.text ?? ''), [sourceLanguage, sourceText, readers]);
  /** Copia automata a traducerii, neatinsa de tine: nu e un „text al tau", deci nu se trimite si nu se salveaza. */
  const isAuto = useCallback(
    (code: string, e: Entry) => e.saved === null && !countPauseMarks(e.script) && plain(e.script) === plain(scriptFromContent(baseOf(code))),
    [baseOf],
  );

  const texts = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [code, e] of Object.entries(entries)) if (e.script.trim() && !isAuto(code, e)) out[code] = e.script;
    return out;
  }, [entries, isAuto]);
  useEffect(() => onChange(texts), [texts, onChange]);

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
    return Boolean(e) && !isAuto(code, e) && e.script !== (e.saved ?? '');
  };

  useImperativeHandle(
    ref,
    () => ({
      saveAll: async () => {
        for (const [code, e] of Object.entries(entries)) {
          if (isAuto(code, e) || e.script === (e.saved ?? '')) continue;
          const bad = await saveCode(code, e);
          if (bad) return MISSING.test(bad) ? null : bad;
        }
        return null;
      },
    }),
    [entries, saveCode, isAuto],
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

  // ----- 1. Traducerea pentru cititori ------------------------------------------------------------------------------
  const setReaderText = (text: string) => setReaders((prev) => (prev[open] ? { ...prev, [open]: { ...prev[open], text } } : prev));

  const generate = () =>
    run(async () => {
      if (!sourceText.trim()) throw new Error('Nu e niciun text de tradus.');
      // Exact textul pe care il cer si cititorii: traducerea intra in acelasi loc si nu se plateste de doua ori.
      const [out] = await deeplTranslate([sourceText], open, sourceLanguage);
      const { text, count } = applyGlossary(out, cur.glossary);
      if (count > 0) await saveReaderTranslation(sourceText, sourceLanguage, open, text);
      setReaders((prev) => ({ ...prev, [open]: { text, saved: text, origin: 'cache' } }));
      setMsg(`Traducerea ${langName} e gata și o văd și cititorii${count ? ` (cu ${count} înlocuiri ținute minte)` : ''}. Citește-o și corectează ce nu-ți place.`);
    });

  const saveReader = () =>
    run(async () => {
      if (!reader || reader.origin !== 'cache') return;
      await saveReaderTranslation(sourceText, sourceLanguage, open, reader.text);
      // Textul pentru voce se tine la zi singur doar daca nu l-ai atins.
      const untouched = !countPauseMarks(cur.script) && plain(cur.script) === plain(scriptFromContent(reader.saved));
      if (untouched) patch(open, { script: scriptFromContent(reader.text) });
      setReaders((prev) => ({ ...prev, [open]: { ...prev[open], saved: reader.text } }));
      setMsg(
        untouched
          ? 'Traducerea e salvată: cititorii o văd acum. Textul pentru voce s-a actualizat și el. DeepL nu a fost chemat.'
          : 'Traducerea e salvată: cititorii o văd acum. DeepL nu a fost chemat. Textul pentru voce are schimbările tale și a rămas neatins; dacă vrei, recopiază-l mai jos.',
      );
    });

  const removeReader = () =>
    run(async () => {
      if (!reader || reader.origin !== 'cache') return;
      if (!window.confirm(`Ștergi traducerea ${langName} din baza de date? Cititorii vor cere una nouă de la DeepL (cost) când deschid articolul în această limbă, sau o generezi tu de aici.`)) return;
      await deleteReaderTranslation(sourceText, sourceLanguage, open);
      setReaders((prev) => {
        const next = { ...prev };
        delete next[open];
        return next;
      });
      setMsg(`Traducerea ${langName} a fost ștearsă din baza de date.`);
    });

  // ----- 2. Textul pentru voce ----------------------------------------------------------------------------------
  const recopy = () => {
    if (cur.script.trim() && !window.confirm('Textul pentru voce de acum (cu pauzele tale) se înlocuiește cu o copie a traducerii. Continui?')) return;
    dismissed.current.delete(open);
    patch(open, { script: scriptFromContent(base) });
    setMsg('Am copiat traducerea. Adaugă pauze sau corectează ce vrei; DeepL nu a fost chemat.');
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

  const customSeconds = parseFloat(customSec.replace(',', '.'));
  const customOk = Number.isFinite(customSeconds) && customSeconds >= PAUSE_MIN_S && customSeconds <= PAUSE_MAX_S;

  const save = () =>
    run(async () => {
      const bad = await saveCode(open, cur);
      if (bad) throw new Error(MISSING.test(bad) ? MISSING_MSG : bad);
      setMsg('Salvat. La „Generează audio” se folosește acest text.');
    });

  const reset = () =>
    run(async () => {
      if (!window.confirm(`Ștergi textul pentru voce (${langName})? Vocea va citi din nou traducerea, fără pauzele tale.`)) return;
      const bad = await deleteScript(slug, open);
      if (bad && !MISSING.test(bad)) throw new Error(bad);
      dismissed.current.add(open);
      setEntries((prev) => ({ ...prev, [open]: EMPTY }));
      setMsg('Șters. Vocea citește traducerea, fără pauze puse de tine.');
    });

  const field = 'rounded-lg border border-white/25 bg-[#111] px-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/30';
  const smallBtn = 'rounded-lg border border-white/30 px-3 py-1.5 text-xs text-white transition-colors hover:bg-white/10 disabled:opacity-50';
  const solidBtn = 'rounded-lg bg-white px-4 py-2 text-sm font-medium text-black transition-opacity hover:opacity-80 disabled:opacity-50';
  const pauses = countPauseMarks(cur.script);
  const hasOwn = (code: string) => Boolean(texts[code]);
  const readerDirty = reader?.origin === 'cache' && reader.text !== reader.saved;

  return (
    <details className="force-white-text mb-3 rounded-lg border border-white/15 bg-white/5" data-testid="voice-script">
      <summary className="cursor-pointer list-none p-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        ✏️ Traducere și text pentru voce — corectezi traducerea, pui pauze, înlocuiești cuvinte
        {Object.keys(texts).length > 0 && <span className="ml-2 text-xs font-normal text-emerald-300">({Object.keys(texts).map((c) => c.toUpperCase()).join(', ')} cu text pentru voce)</span>}
      </summary>

      <div className="space-y-4 p-3 pt-0">
        <p className="text-[11px] leading-relaxed text-white/70">
          Un singur text pe limbă: traducerea DeepL se generează o dată (când un cititor schimbă limba, sau de aici) și o folosesc și cititorii, și vocea. Pasul 2 pornește ca o <b>copie</b> a ei, fără DeepL. Salvează articolul înainte, ca să se găsească traducerea lui.
        </p>
        {missingTable && (
          <p className="rounded border border-yellow-400/40 bg-yellow-500/10 px-2 py-1.5 text-[11px] text-yellow-200">
            Ca textul pentru voce să se păstreze între sesiuni, rulează <code>STEP_181226_AUDIO_SCRIPTS.sql</code> în Supabase. Până atunci, merge pentru generarea de acum, dar nu se salvează.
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
              className={`rounded-full border px-3 py-1.5 text-xs ${open === l.code ? 'border-transparent bg-white text-black' : 'border-white/25 hover:bg-white/10'}`}
              style={{ minHeight: 0 }}
            >
              {l.name}
              {l.code !== sourceLanguage && readers[l.code] ? ' ✓' : ''}
              {hasOwn(l.code) ? ' •' : ''}
              {dirty(l.code) ? ' *' : ''}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-white/55">✓ = există traducere pentru cititori · • = are text pentru voce · * = nesalvat</p>

        {/* ---------------- 1. Traducerea pentru cititori ---------------- */}
        {!isSource && (
          <section className="space-y-2 rounded-lg border border-white/15 p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-white/80">1 · Traducerea pentru cititori ({langName}) — se vede pe site</h4>
            {!loaded ? (
              <p className="text-xs text-white/60">Se caută traducerea…</p>
            ) : reader?.origin === 'manual' ? (
              <p className="text-xs text-white/70">Cititorii văd traducerea scrisă de tine în formularul de mai sus. O corectezi acolo; de aici pornește textul pentru voce.</p>
            ) : reader ? (
              <>
                <p className="text-xs text-emerald-300">✓ Traducerea există (DeepL) și o văd cititorii. O poți corecta; nu se cheamă DeepL.</p>
                <textarea value={reader.text} onChange={(e) => setReaderText(e.target.value)} rows={8} disabled={disabled} className={`w-full leading-relaxed ${field}`} aria-label={`Traducerea pentru cititori, ${langName}`} />
                <WordReplace
                  tone="dark"
                  text={reader.text}
                  langName={langName}
                  onText={setReaderText}
                  onRemember={(rule) => patch(open, { glossary: [...cur.glossary.filter((g) => g.from.toLowerCase() !== rule.from.toLowerCase()), rule] })}
                  onReplaced={(rule) => patch(open, { script: replaceWord(cur.script, rule.from, rule.to).text })}
                />
                <p className="text-[11px] text-white/55">Înlocuirea de cuvinte se face și în textul pentru voce (pauzele rămân). Apoi apasă „Salvează traducerea”.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void saveReader()} disabled={busy || disabled || !readerDirty} className={solidBtn} style={{ minHeight: 0 }}>
                    Salvează traducerea
                  </button>
                  {readerDirty && <span className="text-[11px] text-yellow-200">schimbări nesalvate</span>}
                  <button type="button" onClick={() => void removeReader()} disabled={busy || disabled} className={smallBtn} style={{ minHeight: 0 }}>
                    Șterge traducerea din baza de date
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-white/70">
                  Încă nu există traducere în {langName}. Apare singură când un cititor deschide articolul în această limbă — sau o generezi acum, o singură dată (DeepL), iar cititorii o primesc și ei.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void generate()} disabled={busy || disabled || !sourceText.trim()} className={smallBtn} style={{ minHeight: 0 }}>
                    {busy ? 'Se traduce…' : `Generează traducerea cu DeepL (${langName})`}
                  </button>
                  <button type="button" onClick={() => void loadAll()} disabled={busy} className={smallBtn} style={{ minHeight: 0 }}>
                    Verifică din nou
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* ---------------- 2. Textul pentru voce ---------------- */}
        <section className="space-y-2 rounded-lg border border-white/15 p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-white/80">{isSource ? '' : '2 · '}Text pentru voce ({langName}) — doar pentru audio, nu apare pe site</h4>
          {!hasBase ? (
            <p className="text-xs text-white/70">{isSource ? 'Articolul nu are text.' : 'Textul pentru voce se poate edita după ce există traducerea (pasul 1).'}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={recopy} disabled={busy || disabled} className={smallBtn} style={{ minHeight: 0 }}>
                  {isSource ? 'Recopiază textul articolului' : 'Recopiază din traducerea cititorilor'}
                </button>
              </div>

              <textarea
                ref={area}
                value={cur.script}
                onChange={(e) => patch(open, { script: e.target.value })}
                rows={14}
                disabled={disabled}
                className={`w-full leading-relaxed ${field}`}
                aria-label={`Text pentru voce, ${langName}`}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => addPause(PAUSE_SHORT_TAG)} className={smallBtn} style={{ minHeight: 0 }} title="Pauză scurtă (aprox. 0,7 s) la cursor">
                  + Pauză scurtă
                </button>
                <button type="button" onClick={() => addPause(PAUSE_LONG_TAG)} className={smallBtn} style={{ minHeight: 0 }} title="Pauză lungă (aprox. 1,4 s) la cursor">
                  + Pauză lungă
                </button>
                <span className="flex items-center gap-1.5">
                  <input
                    value={customSec}
                    onChange={(e) => setCustomSec(e.target.value)}
                    inputMode="decimal"
                    aria-label="Durata pauzei, în secunde"
                    className={`w-16 text-center ${field} !py-1.5 !text-xs`}
                  />
                  <button type="button" onClick={() => addPause(pauseTag(customSeconds))} disabled={!customOk} className={smallBtn} style={{ minHeight: 0 }} title="Pauză cu durata scrisă, la cursor">
                    + Pauză de {customOk ? String(Math.round(customSeconds * 10) / 10).replace('.', ',') : '?'} s
                  </button>
                </span>
              </div>
              <p className="text-[11px] text-white/55">
                {cur.script.length.toLocaleString('ro-RO')} caractere · {pauses} {pauses === 1 ? 'pauză pusă' : 'pauze puse'} de tine · durata se poate între {String(PAUSE_MIN_S).replace('.', ',')} și {PAUSE_MAX_S} secunde
              </p>
              <p className="text-[11px] leading-relaxed text-white/55">
                Pune cursorul în text și apasă o pauză: apare ca <code>{PAUSE_SHORT_TAG}</code>, <code>{PAUSE_LONG_TAG}</code> sau <code>[pauză 2s]</code>. Poți schimba cifra de mână. Un rând gol între paragrafe = pauză lungă, automat. O liniuță între cuvinte („acesta - acela”) devine pauză, nu „minus”.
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
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-white/60">Înlocuiri ținute minte ({langName})</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {cur.glossary.map((g) => (
                      <li key={g.from} className="flex items-center gap-1 rounded-full border border-white/25 px-2.5 py-1 text-xs">
                        {g.from} → {g.to}
                        <button type="button" aria-label={`Șterge regula ${g.from}`} onClick={() => patch(open, { glossary: cur.glossary.filter((x) => x.from !== g.from) })} className="px-1 text-white/60 hover:text-white" style={{ minHeight: 0, minWidth: 0 }}>
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-[11px] text-white/50">Se aplică singure la traducerea următoare. Se salvează odată cu textul.</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-3">
                <button type="button" onClick={() => void save()} disabled={busy || disabled} className={solidBtn} style={{ minHeight: 0 }}>
                  Salvează textul pentru voce
                </button>
                <button type="button" onClick={() => void reset()} disabled={busy || disabled || (!cur.script && cur.glossary.length === 0 && cur.saved === null)} className={smallBtn} style={{ minHeight: 0 }}>
                  Șterge textul meu pentru voce
                </button>
              </div>
            </>
          )}
        </section>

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
      </div>
    </details>
  );
});

export default VoiceScriptEditor;
