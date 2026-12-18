'use client';

// Imaginea de fundal pentru Launcher 04-06 (un stil, o tema): una din cele 29 din aplicatie, o imagine deja folosita
// in baza de date (bloguri, marturii, versete, reels) sau una incarcata de tine direct din telefon / calculator.

import React, { useState } from 'react';
import Image from 'next/image';
import { createClient } from '@/lib/supabase';
import { LAUNCHER_BG_COUNT, LAUNCHER_CUSTOM_DEFAULTS, customBaseFilter, type LauncherCustom, type LauncherTone } from '@/lib/launcherBg';
import { downloadEditedImage } from '@/lib/imageEffectsRender';
import MediaUpload from '@/components/admin/MediaUpload';
import ImageEffectsEditor from '@/components/admin/ImageEffectsEditor';

interface GalleryItem {
  url: string;
  source: string;
}

let galleryPromise: Promise<GalleryItem[]> | null = null;

/** Imaginile deja urcate si folosite in aplicatie, o singura data, fara dubluri. */
function loadGallery(): Promise<GalleryItem[]> {
  if (galleryPromise) return galleryPromise;
  galleryPromise = (async () => {
    const sb = createClient();
    const sources: { table: string; column: string; label: string }[] = [
      { table: 'daily_verses', column: 'background_image_url', label: 'Vers' },
      { table: 'reels', column: 'background_image_url', label: 'Reel' },
      { table: 'blog_posts', column: 'image_url', label: 'Blog' },
      { table: 'testimonies', column: 'image_url', label: 'Mărturie' },
    ];
    const seen = new Set<string>();
    const out: GalleryItem[] = [];
    for (const s of sources) {
      try {
        const { data, error } = await sb.from(s.table).select(s.column).not(s.column, 'is', null).order('created_at', { ascending: false }).limit(60);
        if (error) continue;
        for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
          const url = row[s.column];
          if (typeof url === 'string' && /^https?:\/\//.test(url) && !seen.has(url)) {
            seen.add(url);
            out.push({ url, source: s.label });
          }
        }
      } catch {
        /* o sursa lipsa nu opreste restul */
      }
    }
    return out;
  })();
  return galleryPromise;
}

/** Imagine intunecata (text alb) sau deschisa (text negru)? Citeste luminozitatea medie; null daca browserul nu lasa. */
function detectTone(url: string): Promise<LauncherTone | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 24, 24);
        const px = ctx.getImageData(0, 0, 24, 24).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        resolve(sum / (px.length / 4) > 140 ? 'light' : 'dark');
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

interface Props {
  title: string;
  /** Una din cele 29 de imagini (0 = automat). */
  value: number;
  custom: LauncherCustom;
  onChange: (n: number) => void;
  onCustom: (c: LauncherCustom) => void;
}

export default function LauncherBgPicker({ title, value, custom, onChange, onCustom }: Props) {
  const [gallery, setGallery] = useState<GalleryItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  const pickUrl = async (url: string) => {
    onCustom({ ...custom, url });
    if (!url) return;
    setBusy(true);
    const tone = await detectTone(url);
    setBusy(false);
    if (tone) onCustom({ ...custom, url, tone });
  };

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [progress, setProgress] = useState('');
  const download = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const notice = await downloadEditedImage(
        custom,
        `launcher-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
        (done, total) => setProgress(`${done}/${total}`),
      );
      if (notice) setSaveError(notice);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Nu am putut salva imaginea.');
    } finally {
      setSaving(false);
      setProgress('');
    }
  };

  const openGallery = (open: boolean) => {
    if (open && !gallery) void loadGallery().then(setGallery);
  };

  const hasCustom = Boolean(custom.url);
  const summaryText = hasCustom ? 'Imagine proprie' : value > 0 ? `Imaginea ${value}` : 'Auto';

  return (
    <details className="group rounded-lg border border-black/10 dark:border-white/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-2.5 text-sm text-black dark:text-white [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">{title}</span>
        <span className="flex items-center gap-2 text-xs text-black/60 dark:text-white/60">
          {hasCustom ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={custom.url} alt="" className="h-8 w-8 rounded object-cover" loading="lazy" />
          ) : value > 0 ? (
            <span className="relative block h-8 w-8 overflow-hidden rounded">
              <Image src={`/${value}.jpg`} alt="" fill sizes="32px" loading="lazy" className="object-cover" />
            </span>
          ) : null}
          {summaryText}
          <svg className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>

      <div className="space-y-3 p-2.5 pt-0">
        <div className="rounded-lg border border-black/10 p-2.5 dark:border-white/15">
          <MediaUpload label="Imaginea ta (din telefon sau calculator)" kind="image" folder="launcher" value={custom.url} onChange={(url) => void pickUrl(url)} />
          {hasCustom && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-black/70 dark:text-white/70">
              <span>Culoarea textului{busy ? ' (se detectează…)' : ''}:</span>
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onCustom({ ...custom, tone: t })}
                  aria-pressed={custom.tone === t}
                  className={`rounded-full border px-3 py-1 ${custom.tone === t ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black' : 'border-black/20 text-black dark:border-white/25 dark:text-white'}`}
                  style={{ minHeight: 0 }}
                >
                  {t === 'dark' ? 'Alb (imagine închisă)' : 'Negru (imagine deschisă)'}
                </button>
              ))}
              <button type="button" onClick={() => onCustom({ ...custom, url: '' })} className="rounded-full px-3 py-1 text-red-600 dark:text-red-400" style={{ minHeight: 0 }}>
                Folosește imaginile aplicației
              </button>
            </div>
          )}
        </div>

        {hasCustom && (
          <div className="space-y-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
            <p className="text-sm font-semibold text-black dark:text-white">Editează imaginea (rezultatul se vede live, apoi apeși „Salvează”)</p>
            {([
              ['brightness', 'Lumină', 50, 150, '%'],
              ['contrast', 'Contrast', 50, 150, '%'],
              ['blur', 'Încețoșare', 0, 20, 'px'],
            ] as const).map(([key, label, min, max, unit]) => (
              <label key={key} className="block text-xs font-semibold uppercase tracking-wide text-black/60 dark:text-white/60">
                {label}: {custom[key]}
                {unit}
                <input type="range" min={min} max={max} value={custom[key]} onChange={(e) => onCustom({ ...custom, [key]: Number(e.target.value) })} className="mt-1 w-full accent-black dark:accent-white" />
              </label>
            ))}
            <ImageEffectsEditor
              title="Efecte (noise, grain, sepia, alb-negru, vignette...)"
              hint="Aceleași efecte ca la reels. Bifezi un efect și îl reglezi; imaginea de dedesubt arată exact cum va fi pe prima pagină."
              imageUrl={custom.url}
              value={custom.fx}
              onChange={(fx) => onCustom({ ...custom, fx })}
              previewAspect="9/16"
              baseFilter={customBaseFilter(custom)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void download()}
                className="rounded-lg border border-black/20 px-3 py-2 text-sm font-medium text-black transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
              >
                {saving ? `Se pregătește…${progress ? ` (${progress})` : ''}` : 'Bild herunterladen (imaginea editată)'}
              </button>
              <button
                type="button"
                onClick={() => onCustom({ ...custom, fx: { ...LAUNCHER_CUSTOM_DEFAULTS['hero-dark'].fx }, brightness: 100, contrast: 100, blur: 0 })}
                className="rounded-lg px-3 py-2 text-sm text-black/70 dark:text-white/70"
                style={{ minHeight: 0 }}
              >
                Șterge editarea
              </button>
            </div>
            {saveError && <p className="text-xs text-red-600 dark:text-red-400">{saveError}</p>}
            <p className="text-xs text-black/55 dark:text-white/55">Se salvează un fișier JPG (sau PNG, dacă imaginea e PNG) cu lumina, contrastul și efectele de mai sus. Un GIF animat se salvează tot ca GIF animat, editat cadru cu cadru (în Chrome sau Edge; poate dura câteva secunde și are cel mult 540 px).</p>
          </div>
        )}

        <details className="rounded-lg border border-black/10 dark:border-white/15" onToggle={(e) => openGallery((e.currentTarget as HTMLDetailsElement).open)}>
          <summary className="cursor-pointer list-none p-2.5 text-sm font-semibold text-black dark:text-white [&::-webkit-details-marker]:hidden">Din imaginile deja urcate (bloguri, versete, reels)</summary>
          <div className="p-2.5 pt-0">
            {gallery === null ? (
              <p className="text-xs text-black/55 dark:text-white/55">Se încarcă…</p>
            ) : gallery.length === 0 ? (
              <p className="text-xs text-black/55 dark:text-white/55">Nu am găsit imagini.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {gallery.map((g) => (
                  <button
                    key={g.url}
                    type="button"
                    onClick={() => void pickUrl(g.url)}
                    aria-pressed={custom.url === g.url}
                    className={`relative h-20 overflow-hidden rounded-lg border ${custom.url === g.url ? 'border-black ring-2 ring-black dark:border-white dark:ring-white' : 'border-black/15 dark:border-white/20'}`}
                    style={{ minHeight: 0 }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    <span className="absolute bottom-0.5 right-1 rounded bg-black/60 px-1 text-[10px] text-white">{g.source}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </details>

        <p className="text-xs text-black/55 dark:text-white/55">Sau alege una din imaginile aplicației (se folosește cât timp nu e aleasă o imagine proprie):</p>
        <div className="grid grid-cols-5 gap-2">
          {[0, ...Array.from({ length: LAUNCHER_BG_COUNT }, (_, i) => i + 1)].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={value === n}
              aria-label={n === 0 ? 'Automat' : `Imaginea ${n}`}
              className={`relative flex h-20 items-center justify-center overflow-hidden rounded-lg border text-xs font-semibold ${value === n && !hasCustom ? 'border-black ring-2 ring-black dark:border-white dark:ring-white' : 'border-black/15 dark:border-white/20'}`}
              style={{ minHeight: 0 }}
            >
              {n === 0 ? <span className="px-1 text-center text-black dark:text-white">Auto</span> : <Image src={`/${n}.jpg`} alt="" fill sizes="80px" loading="lazy" className="object-cover" />}
              {n > 0 && <span className="absolute bottom-0.5 right-1 rounded bg-black/60 px-1 text-[10px] text-white">{n}</span>}
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
