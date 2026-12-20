'use client';

// Pasul 2708020 — scrii versetul zilei.
// Un verset pe zi. Îl poți schimba oricând, iar cele vechi rămân în listă.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase';
import ImageUpload from '@/components/ImageUpload';
import { cleanupReplaced, cleanupDeleted, storageFolder } from '@/lib/storageCleanup';
import { triggerPush } from '@/lib/pushTrigger';
import ImageEffectsEditor from '@/components/admin/ImageEffectsEditor';
import { DEFAULT_IMAGE_EFFECTS, type ImageEffectSettings } from '@/components/ImageEffectLayers';

const LANGS = [
  { code: 'ro', name: 'Română' },
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
] as const;

type LangCode = (typeof LANGS)[number]['code'];

interface VerseRow {
  id: string;
  for_day: string;
  content_ro: string;
  reference_ro: string | null;
  published: boolean;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const emptyLangs = (): Record<LangCode, string> => ({ ro: '', de: '', en: '', ru: '' });

/** Cate zile se pastreaza versetele vechi; ce e mai vechi se sterge din baza de date. */
const KEEP_DAYS = 30;

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Luni, in format ISO, al saptamanii in care cade ziua data. */
function weekStart(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function VerseListItem({
  v,
  onEdit,
  onReuse,
  onRemove,
}: {
  v: VerseRow;
  onEdit: (day: string) => void;
  onReuse: (v: VerseRow) => void;
  onRemove: (v: VerseRow) => void;
}) {
  const isToday = v.for_day === todayISO();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-black/10 px-3 py-2 dark:border-white/10">
      <span className="min-w-0">
        <span className="mr-2 font-mono text-xs text-black/50 dark:text-white/50">{v.for_day}</span>
        <span className="text-sm text-black dark:text-white">
          {v.content_ro.slice(0, 70)}
          {v.content_ro.length > 70 ? '…' : ''}
        </span>
        {!v.published && (
          <span className="ml-2 rounded-full bg-black/10 px-2 py-0.5 text-[11px] text-black/60 dark:bg-white/10 dark:text-white/60">
            ciornă
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-wrap gap-2">
        {!isToday && (
          <button
            type="button"
            onClick={() => onReuse(v)}
            className="rounded-lg border border-black/15 px-3 py-1 text-xs text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
          >
            Refolosește pentru azi
          </button>
        )}
        <button
          type="button"
          onClick={() => onEdit(v.for_day)}
          className="rounded-lg border border-black/15 px-3 py-1 text-xs text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
        >
          Editează
        </button>
        <button
          type="button"
          onClick={() => onRemove(v)}
          className="rounded-lg px-3 py-1 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
        >
          Șterge
        </button>
      </span>
    </li>
  );
}

export default function DailyVerseAdmin() {
  const [items, setItems] = useState<VerseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [note, setNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [forDay, setForDay] = useState(todayISO());
  const [contents, setContents] = useState<Record<LangCode, string>>(emptyLangs());
  const [references, setReferences] = useState<Record<LangCode, string>>(emptyLangs());
  const [openLang, setOpenLang] = useState<LangCode>('ro');
  const [imageUrl, setImageUrl] = useState('');
  const [opacity, setOpacity] = useState(15);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [blur, setBlur] = useState(0);
  const [textColor, setTextColor] = useState<'auto' | 'light' | 'dark'>('auto');
  const [published, setPublished] = useState(true);
  const [effects, setEffects] = useState<ImageEffectSettings>(DEFAULT_IMAGE_EFFECTS);

  const say = useCallback((kind: 'ok' | 'err', text: string) => {
    setNote({ kind, text });
    setTimeout(() => setNote(null), 6000);
  }, []);

  // Poza salvata pentru ziua aleasa: daca o schimbi, cea veche se sterge din Storage.
  const originalImage = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Se pastreaza doar ultimele 30 de zile: ce e mai vechi se sterge din baza de date.
      const old = await createClient()
        .from('daily_verses')
        .delete()
        .lt('for_day', isoDaysAgo(KEEP_DAYS))
        .select('id, background_image_url, audio_url');
      if (!old.error && old.data && old.data.length > 0) {
        say('ok', `${old.data.length} versete mai vechi de ${KEEP_DAYS} de zile au fost șterse.`);
        const files = (old.data as unknown as { background_image_url: string | null; audio_url: string | null }[]).flatMap((r) => [r.background_image_url, r.audio_url]);
        void cleanupDeleted(files);
      }

      const { data, error } = await createClient()
        .from('daily_verses')
        .select('id, for_day, content_ro, reference_ro, published')
        .order('for_day', { ascending: false })
        .limit(60);
      if (error) {
        if (error.code === '42P01') setTableMissing(true);
        setItems([]);
        return;
      }
      setItems((data || []) as unknown as VerseRow[]);
    } finally {
      setLoading(false);
    }
  }, [say]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Pune un verset vechi pe ziua de azi (inlocuieste ce era deja pe azi). */
  const reuseToday = useCallback(
    async (v: VerseRow) => {
      const today = todayISO();
      const sb = createClient();
      const existing = items.find((x) => x.for_day === today);
      if (existing && !window.confirm('Pe azi există deja un verset. Îl înlocuiesc cu acesta?')) return;

      const { data: full, error: readError } = await sb.from('daily_verses').select('*').eq('id', v.id).maybeSingle();
      if (readError || !full) {
        say('err', 'Nu am putut citi versetul.');
        return;
      }
      const { id: _id, created_at: _c, updated_at: _u, for_day: _d, ...rest } = full as Record<string, unknown>;
      const { error } = await sb
        .from('daily_verses')
        .upsert({ ...rest, for_day: today, published: true, updated_at: new Date().toISOString() }, { onConflict: 'for_day' });
      if (error) {
        say('err', `Nu am putut refolosi: ${error.message}`);
        return;
      }
      say('ok', 'Versetul este acum pe ziua de azi.');
      void triggerPush();
      setForDay(today);
      await load();
    },
    [items, load, say],
  );

  /** Aduce în formular versetul zilei alese, dacă există deja unul. */
  const loadDay = useCallback(async (day: string) => {
    const { data } = await createClient()
      .from('daily_verses')
      .select('*')
      .eq('for_day', day)
      .maybeSingle();

    if (!data) {
      originalImage.current = null;
      setContents(emptyLangs());
      setReferences(emptyLangs());
      setImageUrl('');
      setOpacity(15);
      setBrightness(100);
      setContrast(100);
      setBlur(0);
      setTextColor('auto');
      setPublished(true);
      setEffects(DEFAULT_IMAGE_EFFECTS);
      return;
    }

    const r = data as unknown as Record<string, unknown>;
    const c = emptyLangs();
    const ref = emptyLangs();
    LANGS.forEach(({ code }) => {
      c[code] = (r[`content_${code}`] as string) || '';
      ref[code] = (r[`reference_${code}`] as string) || '';
    });
    setContents(c);
    setReferences(ref);
    setImageUrl((r.background_image_url as string) || '');
    originalImage.current = (r.background_image_url as string) || null;
    setOpacity((r.background_opacity as number) ?? 15);
    setBrightness((r.image_brightness as number) ?? 100);
    setContrast((r.image_contrast as number) ?? 100);
    setBlur((r.image_blur as number) ?? 0);
    setTextColor(((r.text_color as string) || 'auto') as 'auto' | 'light' | 'dark');
    setPublished(Boolean(r.published));
    setEffects({
      ...DEFAULT_IMAGE_EFFECTS,
      effectNoise: Boolean(r.effect_noise),
      effectGrain: Boolean(r.effect_grain),
      grainOpacity: (r.grain_opacity as number) ?? DEFAULT_IMAGE_EFFECTS.grainOpacity,
      effectSepia: Boolean(r.effect_sepia),
      sepiaIntensity: (r.sepia_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.sepiaIntensity,
      effectVignette: Boolean(r.effect_vignette),
      vignetteIntensity: (r.vignette_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.vignetteIntensity,
      effectBw: Boolean(r.effect_bw),
      effectBloom: Boolean(r.effect_bloom),
      effectLetterbox: Boolean(r.effect_letterbox),
      effectLightLeak: Boolean(r.effect_light_leak),
      noiseIntensity: (r.noise_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.noiseIntensity,
      bwIntensity: (r.bw_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.bwIntensity,
      bloomIntensity: (r.bloom_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.bloomIntensity,
      letterboxSize: (r.letterbox_size as number) ?? DEFAULT_IMAGE_EFFECTS.letterboxSize,
      lightLeakIntensity: (r.light_leak_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.lightLeakIntensity,
    });
  }, []);

  useEffect(() => {
    void loadDay(forDay);
  }, [forDay, loadDay]);

  const save = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!contents.ro.trim()) {
        say('err', 'Versetul în română este obligatoriu.');
        return;
      }

      setSaving(true);
      try {
        const payload: Record<string, unknown> = {
          for_day: forDay,
          background_image_url: imageUrl.trim() || null,
          background_opacity: opacity,
          image_brightness: brightness,
          image_contrast: contrast,
          image_blur: blur,
          text_color: textColor,
          published,
          updated_at: new Date().toISOString(),
          effect_noise: effects.effectNoise,
          effect_grain: effects.effectGrain,
          grain_opacity: effects.grainOpacity,
          effect_sepia: effects.effectSepia,
          sepia_intensity: effects.sepiaIntensity,
          effect_vignette: effects.effectVignette,
          vignette_intensity: effects.vignetteIntensity,
          effect_bw: Boolean(effects.effectBw),
          effect_bloom: Boolean(effects.effectBloom),
          effect_letterbox: Boolean(effects.effectLetterbox),
          effect_light_leak: Boolean(effects.effectLightLeak),
          noise_intensity: effects.noiseIntensity ?? 35,
          bw_intensity: effects.bwIntensity ?? 50,
          bloom_intensity: effects.bloomIntensity ?? 50,
          letterbox_size: effects.letterboxSize ?? 8,
          light_leak_intensity: effects.lightLeakIntensity ?? 50,
        };
        LANGS.forEach(({ code }) => {
          payload[`content_${code}`] = contents[code].trim() || (code === 'ro' ? contents.ro.trim() : null);
          payload[`reference_${code}`] = references[code].trim() || null;
        });

        const { error } = await createClient()
          .from('daily_verses')
          .upsert(payload, { onConflict: 'for_day' });

        if (error) {
          // Coloanele de reglaj lipsesc daca STEP_2708023 nu a fost rulat.
          if (error.code === '42703' || error.code === 'PGRST204') {
            const {
              image_brightness: _b,
              image_contrast: _c,
              image_blur: _bl,
              noise_intensity: _ni,
              bw_intensity: _bwi,
              bloom_intensity: _bli,
              letterbox_size: _ls,
              light_leak_intensity: _lli,
              ...fara
            } = payload;
            const retry = await createClient()
              .from('daily_verses')
              .upsert(fara, { onConflict: 'for_day' });
            if (!retry.error) {
              say('err', 'Salvat, dar reglajele de imagine nu au fost păstrate. Rulează STEP_2708023_VERSET_IMAGINE.sql și STEP_2708028_VERSET_NIVELE.sql în Supabase.');
              await load();
              return;
            }
          }
          say('err', `Nu am putut salva: ${error.message}`);
          return;
        }
        say('ok', 'Versetul zilei a fost salvat.');
        void triggerPush();
        void cleanupReplaced(originalImage.current, imageUrl.trim() || null);
        originalImage.current = imageUrl.trim() || null;
        await load();
      } finally {
        setSaving(false);
      }
    },
    [forDay, contents, references, imageUrl, opacity, brightness, contrast, blur, textColor, published, effects, load, say],
  );

  const remove = useCallback(
    async (v: VerseRow) => {
      if (!window.confirm(`Ștergi versetul din ${v.for_day}?`)) return;
      const sb = createClient();
      const { data: doomed } = await sb.from('daily_verses').select('background_image_url, audio_url').eq('id', v.id).maybeSingle();
      const { error } = await sb.from('daily_verses').delete().eq('id', v.id);
      if (error) {
        say('err', `Nu am putut șterge: ${error.message}`);
        return;
      }
      const d = doomed as { background_image_url?: string | null; audio_url?: string | null } | null;
      void cleanupDeleted([d?.background_image_url, d?.audio_url]);
      say('ok', 'Verset șters.');
      await load();
    },
    [load, say],
  );

  const inputClass =
    'w-full rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-black text-black dark:text-white px-3 py-2 text-sm outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors';
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wide text-black/60 dark:text-white/60 mb-1';

  if (tableMissing) {
    return (
      <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-sm text-black dark:text-white">
        <p className="mb-2 font-semibold">Tabelul versetelor nu există încă.</p>
        <p className="text-black/70 dark:text-white/70">
          Rulează <code className="rounded bg-black/10 px-1 dark:bg-black/40">STEP_2708020_VERSET_ZILNIC.sql</code> în
          Supabase → SQL Editor, apoi reîncarcă pagina.
        </p>
      </div>
    );
  }

  return (
    <div>
      {note && (
        <p
          className={`mb-4 rounded-lg px-4 py-2 text-sm ${
            note.kind === 'ok'
              ? 'border border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300'
              : 'border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300'
          }`}
        >
          {note.text}
        </p>
      )}

      <form onSubmit={save} className="mb-10 grid gap-4">
        <div>
          <label className={labelClass}>Pentru ziua</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={forDay}
              onChange={(e) => setForDay(e.target.value)}
              className={`${inputClass} !w-auto`}
            />
            {[0, 1, 2].map((n) => {
              const d = new Date();
              d.setDate(d.getDate() + n);
              const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForDay(iso)}
                  className={`btn-solid rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    forDay === iso
                      ? 'border-transparent bg-black text-white dark:bg-white dark:text-black'
                      : 'border-black/15 text-black/70 dark:border-white/15 dark:text-white/70'
                  }`}
                >
                  {n === 0 ? 'Azi' : n === 1 ? 'Mâine' : 'Poimâine'}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
            Poți pregăti versetul din timp: alege „Mâine” (sau orice zi viitoare). Se afișează singur la ora 00:00, iar notificarea pleacă după ora 07:00 (Berlin).
            Dacă pentru ziua de azi nu există niciunul, cititorul vede „Se actualizează&ldquo;.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setOpenLang(l.code)}
              className={`btn-solid rounded-full border px-4 py-1.5 text-sm transition-colors ${
                openLang === l.code
                  ? 'border-transparent bg-black text-white dark:bg-white dark:text-black'
                  : 'border-black/15 text-black/70 hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10'
              }`}
            >
              {l.name}
              {contents[l.code].trim() ? ' •' : ''}
            </button>
          ))}
        </div>

        <div>
          <label className={labelClass}>
            Versetul{openLang === 'ro' ? '' : ' (gol = se traduce automat din română)'}
          </label>
          <textarea
            value={contents[openLang]}
            onChange={(e) => setContents((c) => ({ ...c, [openLang]: e.target.value }))}
            rows={5}
            className={`${inputClass} leading-relaxed`}
            placeholder={openLang === 'ro' ? 'Fiindcă atât de mult a iubit Dumnezeu lumea…' : ''}
          />
        </div>

        <div>
          <label className={labelClass}>Referința (Ioan 3:16)</label>
          <input
            type="text"
            value={references[openLang]}
            onChange={(e) => setReferences((r) => ({ ...r, [openLang]: e.target.value }))}
            className={inputClass}
          />
        </div>

        <div className="rounded-xl border border-black/10 p-4 dark:border-white/10">
          <p className={labelClass}>Imaginea din fundal (opțional)</p>
          <ImageUpload currentImageUrl={imageUrl} onImageUploaded={setImageUrl} folder={storageFolder('verset', forDay)} />

          {imageUrl && (
            <>
              <div className="mt-4">
                <label className={labelClass}>Cât de tare se vede imaginea: {opacity}%</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Lumina: {brightness}%</label>
                  <input
                    type="range"
                    min={20}
                    max={180}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
                    Sub 100 = mai întunecată. Peste 100 = mai deschisă.
                  </p>
                </div>
                <div>
                  <label className={labelClass}>Contrast: {contrast}%</label>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
                    Mai puțin = blândă. Mai mult = dură.
                  </p>
                </div>
                <div>
                  <label className={labelClass}>Cât de moale: {blur}px</label>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={blur}
                    onChange={(e) => setBlur(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
                    Peste 0, imaginea se estompează și nu mai fură ochiul.
                  </p>
                </div>
              </div>

              {/* Cum va arăta */}
              <div className="mt-4">
                <p className={labelClass}>Cum va arăta</p>
                <div className="relative aspect-[9/16] w-40 overflow-hidden rounded-xl bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Previzualizare"
                    className="absolute inset-0 h-full w-full object-cover"
                    style={{
                      opacity: opacity / 100,
                      filter: `brightness(${brightness}%) contrast(${contrast}%) blur(${blur}px)`,
                    }}
                  />
                </div>
              </div>
              <div className="mt-4">
                <ImageEffectsEditor
                  title="Efecte pentru imagine"
                  hint="Imaginea de aici are deja lumina, contrastul și cât de tare se vede, alese mai sus."
                  imageUrl={imageUrl}
                  value={effects}
                  onChange={setEffects}
                  previewAspect="9/16"
                  backgroundOpacity={opacity}
                  onBackgroundOpacityChange={setOpacity}
                  baseFilter={`brightness(${brightness}%) contrast(${contrast}%) blur(${blur}px)`}
                />
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-black/10 p-4 dark:border-white/10">
          <p className={labelClass}>Culoarea textului</p>
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'auto', label: 'Urmează fundalul' },
              { id: 'light', label: 'Mereu alb' },
              { id: 'dark', label: 'Mereu negru' },
            ] as const).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setTextColor(o.id)}
                className={`btn-solid rounded-full border px-4 py-1.5 text-sm transition-colors ${
                  textColor === o.id
                    ? 'border-transparent bg-black text-white dark:bg-white dark:text-black'
                    : 'border-black/15 text-black/70 hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-black dark:text-white">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 accent-black dark:accent-white"
          />
          Publicat
        </label>

        <div>
          <button
            type="submit"
            disabled={saving}
            className="btn-solid rounded-lg bg-black px-5 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {saving ? 'Se salvează…' : 'Salvează versetul zilei'}
          </button>
        </div>
      </form>

      <h3 className="mb-3 text-lg font-bold text-black dark:text-white">
        Ultimele 10 versete
      </h3>

      {loading ? (
        <p className="text-sm text-black/50 dark:text-white/50">Se încarcă…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-black/50 dark:text-white/50">Niciun verset scris încă.</p>
      ) : (
        <ul className="grid gap-2">
          {items.slice(0, 10).map((v) => (
            <VerseListItem key={v.id} v={v} onEdit={setForDay} onReuse={reuseToday} onRemove={remove} />
          ))}
        </ul>
      )}

      {/* Arhiva: versetele mai vechi, pe saptamani. Se pastreaza doar ultimele 30 de zile. */}
      {!loading && items.length > 10 && (
        <details className="mt-6 rounded-xl border border-black/10 dark:border-white/10">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-black dark:text-white">
            Arhivă ({items.length - 10}) — ultimele {KEEP_DAYS} de zile
          </summary>
          <div className="space-y-3 px-3 pb-4">
            {Object.entries(
              items.slice(10).reduce<Record<string, VerseRow[]>>((acc, v) => {
                const key = weekStart(v.for_day);
                (acc[key] ||= []).push(v);
                return acc;
              }, {}),
            )
              .sort((a, b) => (a[0] < b[0] ? 1 : -1))
              .map(([week, list]) => (
                <details key={week} className="rounded-lg">
                  <summary className="cursor-pointer select-none px-1 py-2 text-xs font-semibold uppercase tracking-wide text-black/60 dark:text-white/60">
                    Săptămâna din {week} ({list.length})
                  </summary>
                  <ul className="grid gap-2">
                    {list.map((v) => (
                      <VerseListItem key={v.id} v={v} onEdit={setForDay} onReuse={reuseToday} onRemove={remove} />
                    ))}
                  </ul>
                </details>
              ))}
          </div>
        </details>
      )}
    </div>
  );
}
