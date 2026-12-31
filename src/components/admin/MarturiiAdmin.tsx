'use client';

// =====================================================================
// Pasul 2608004 — MĂRTURII în admin (pasul 2 din 4)
// ---------------------------------------------------------------------
// Același formular ca la bloguri, dar salvează în tabelul `testimonies`.
//
// Ce poți face aici:
//   • scrii o mărturie nouă, o editezi, o ștergi
//   • alegi rubricile în care intră (poate fi în mai multe)
//   • încarci imaginea și îi alegi efectele, cu previzualizare
//   • scrii TU traducerile, în fiecare limbă (așa nu mai plătești DeepL);
//     dacă lași gol, traduce DeepL, ca la bloguri
//   • pornești „Ascultă mărturia" (varianta dinamică)
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createClient } from '@/lib/supabase';
import { triggerPush } from '@/lib/pushTrigger';
import ImageEffectsEditor from '@/components/admin/ImageEffectsEditor';
import ImageUpload from '@/components/ImageUpload';
import { cleanupReplaced, cleanupDeleted, storageFolder } from '@/lib/storageCleanup';
import AdminListFilterBar from '@/components/admin/AdminListFilterBar';
import BlogAudioGenerator from '@/components/admin/BlogAudioGenerator';
import ManualTranslationTools from '@/components/admin/ManualTranslationTools';
import CustomAudioManager from '@/components/admin/CustomAudioManager';
import MarturiiSectionsAdmin from '@/components/admin/MarturiiSectionsAdmin';
import SectionTreePicker from '@/components/admin/SectionTreePicker';
import CategoryField from '@/components/admin/CategoryField';
import { useAdminListFilter } from '@/components/admin/useAdminListFilter';
import {
  DEFAULT_IMAGE_EFFECTS,
  type ImageEffectSettings,
} from '@/components/ImageEffectLayers';

const LANGS = [
  { code: 'ro', name: 'Română' },
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
] as const;

type LangCode = (typeof LANGS)[number]['code'];

interface Section {
  id: string;
  parent_id: string | null;
  name: string;
}

interface Testimony {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  image_url: string | null;
  published: boolean;
  created_at: string | null;
  section_ids: string[] | null;
  /** Ordinea in rubrica (aleasa de tine); gol = dupa data. */
  sort_order?: number | null;
}

/** „Și ei au fost printre noi…" -> „si-ei-au-fost-printre-noi" */
function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[șş]/g, 's')
    .replace(/[țţ]/g, 't')
    .replace(/[ăâ]/g, 'a')
    .replace(/î/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export default function MarturiiAdmin() {
  const [sections, setSections] = useState<Section[]>([]);
  const [items, setItems] = useState<Testimony[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [note, setNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // ---- Formular
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [published, setPublished] = useState(false);
  const [isDynamic, setIsDynamic] = useState(false);
  const [sectionIds, setSectionIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  // Coloana `category_ids` exista doar dupa ce rulezi STEP_2210003_CATEGORII_PESTE_TOT.sql.
  const [hasCategoryColumn, setHasCategoryColumn] = useState(false);
  const [effects, setEffects] = useState<ImageEffectSettings>(DEFAULT_IMAGE_EFFECTS);

  // Limbile in care ai incarcat vocea ta — in ele nu se mai genereaza TTS.
  const [customAudioLangs, setCustomAudioLangs] = useState<string[]>([]);

  // Traducerile scrise de mână, pe limbi. Gol = traduce DeepL.
  const [manual, setManual] = useState<Record<LangCode, { title: string; excerpt: string; content: string }>>({
    ro: { title: '', excerpt: '', content: '' },
    de: { title: '', excerpt: '', content: '' },
    en: { title: '', excerpt: '', content: '' },
    ru: { title: '', excerpt: '', content: '' },
  });
  const [openLang, setOpenLang] = useState<LangCode>('de');

  const editingItem = useMemo(
    () => (editingId ? items.find((i) => i.id === editingId) ?? null : null),
    [editingId, items],
  );

  const say = useCallback((kind: 'ok' | 'err', text: string) => {
    setNote({ kind, text });
    setTimeout(() => setNote(null), kind === 'err' ? 15000 : 6000);
  }, []);

  // ---- Citim rubricile și mărturiile
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sb = createClient();

      const { data: secData } = await sb
        .from('testimony_sections')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      // Pasul 2708023 — rubricile se aleg pas cu pas, nu dintr-o listă lungă.
      setSections(
        ((secData || []) as unknown as Record<string, unknown>[]).map((r) => ({
          id: r.id as string,
          parent_id: (r.parent_id as string) ?? null,
          name: (r.name_ro as string) || '(fără nume)',
        })),
      );

      // `sort_order` exista dupa ce rulezi STEP_201226_ORDINE_MARTURII.sql; pana atunci citim fara el.
      let { data, error } = await sb
        .from('testimonies')
        .select('id, title, slug, excerpt, content, image_url, published, created_at, section_ids, sort_order')
        .order('created_at', { ascending: false });
      if (error && (error.code === '42703' || error.code === 'PGRST204')) {
        const retry = await sb
          .from('testimonies')
          .select('id, title, slug, excerpt, content, image_url, published, created_at, section_ids')
          .order('created_at', { ascending: false });
        data = retry.data as unknown as typeof data;
        error = retry.error;
      }

      if (error) {
        if (error.code === '42P01') setTableMissing(true);
        setItems([]);
        return;
      }
      setItems((data || []) as unknown as Testimony[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poza cu care a fost incarcata marturia: daca o schimbi, cea veche se sterge din Storage.
  const originalImage = useRef<string | null>(null);

  const resetForm = useCallback(() => {
    originalImage.current = null;
    setEditingId(null);
    setTitle('');
    setExcerpt('');
    setContent('');
    setImageUrl('');
    setPublished(false);
    setIsDynamic(false);
    setSectionIds([]);
    setCategoryIds([]);
    setHasCategoryColumn(false);
    setEffects(DEFAULT_IMAGE_EFFECTS);
    setManual({
      ro: { title: '', excerpt: '', content: '' },
      de: { title: '', excerpt: '', content: '' },
      en: { title: '', excerpt: '', content: '' },
      ru: { title: '', excerpt: '', content: '' },
    });
  }, []);

  // ---- Salvare (creează sau modifică)
  const save = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!title.trim() || !content.trim()) {
        say('err', 'Titlul și textul mărturiei sunt obligatorii.');
        return;
      }

      setSaving(true);
      try {
        const sb = createClient();
        const { data: { user } } = await sb.auth.getUser();

        const payload: Record<string, unknown> = {
          title: title.trim(),
          slug: slugify(title),
          // Coloana `excerpt` e obligatorie in baza de date: rezumat gol = text gol, nu `null`.
          excerpt: excerpt.trim(),
          content: content.trim(),
          image_url: imageUrl.trim() || null,
          published,
          is_dynamic: isDynamic,
          section_ids: sectionIds,
          ...(categoryIds.length > 0 || hasCategoryColumn ? { category_ids: categoryIds } : {}),
          updated_at: new Date().toISOString(),
          // Efectele imaginii — aceleași coloane ca la bloguri
          effect_noise: effects.effectNoise,
          effect_grain: effects.effectGrain,
          effect_sepia: effects.effectSepia,
          effect_vignette: effects.effectVignette,
          sepia_intensity: effects.sepiaIntensity,
          vignette_intensity: effects.vignetteIntensity,
          grain_opacity: effects.grainOpacity,
          effect_bw: Boolean(effects.effectBw),
          effect_bloom: Boolean(effects.effectBloom),
          effect_letterbox: Boolean(effects.effectLetterbox),
          effect_light_leak: Boolean(effects.effectLightLeak),
        };

        // Traducerile scrise de tine. Gol -> `null`, adică „lasă DeepL".
        LANGS.forEach(({ code }) => {
          payload[`title_${code}`] = manual[code].title.trim() || null;
          payload[`excerpt_${code}`] = manual[code].excerpt.trim() || null;
          payload[`content_${code}`] = manual[code].content.trim() || null;
        });

        if (!editingId && user?.id) payload.author_id = user.id;

        const send = (body: Record<string, unknown>) =>
          editingId
            ? sb.from('testimonies').update(body).eq('id', editingId)
            : sb.from('testimonies').insert(body);

        let { error } = await send(payload);

        // Pasul 2608005 — dacă lipsesc coloanele pentru traduceri, salvăm
        // restul și îți spunem ce fișier să rulezi. Munca ta nu se pierde.
        const missingColumn =
          error && (error.code === 'PGRST204' || error.code === '42703');

        if (missingColumn) {
          const withoutTranslations = { ...payload };
          LANGS.forEach(({ code }) => {
            delete withoutTranslations[`title_${code}`];
            delete withoutTranslations[`excerpt_${code}`];
            delete withoutTranslations[`content_${code}`];
          });
          ({ error } = await send(withoutTranslations));
          if (!error) {
            say(
              'err',
              'Salvat, DAR traducerile scrise de tine nu au fost păstrate. Rulează STEP_2608005_MARTURII_TEXTE.sql în Supabase.',
            );
            resetForm();
            await load();
            return;
          }
        }

        if (error) {
          say('err', `Nu am putut salva: ${error.message}`);
          return;
        }

        say('ok', editingId ? 'Mărturie actualizată.' : 'Mărturie creată.');
        void triggerPush();
        void cleanupReplaced(originalImage.current, imageUrl.trim() || null);
        const keepId = editingId;
        resetForm();
        await load();
        // Dupa salvare ramai langa mărturia editată, nu sari sus la inceputul paginii.
        if (keepId) {
          requestAnimationFrame(() => {
            document.querySelector(`[data-marturie-id="${keepId}"]`)?.scrollIntoView({ block: 'center' });
          });
        }
      } finally {
        setSaving(false);
      }
    },
    [title, excerpt, content, imageUrl, published, isDynamic, sectionIds, categoryIds, hasCategoryColumn, effects, manual, editingId, load, resetForm, say],
  );

  // ---- Editare
  const startEdit = useCallback(async (id: string) => {
    const sb = createClient();
    const { data, error } = await sb.from('testimonies').select('*').eq('id', id).single();
    if (error || !data) return;

    const r = data as unknown as Record<string, unknown>;
    setEditingId(id);
    setTitle((r.title as string) || '');
    setExcerpt((r.excerpt as string) || '');
    setContent((r.content as string) || '');
    setImageUrl((r.image_url as string) || '');
    originalImage.current = (r.image_url as string) || null;
    setPublished(Boolean(r.published));
    setIsDynamic(Boolean(r.is_dynamic));
    setSectionIds(Array.isArray(r.section_ids) ? (r.section_ids as string[]) : []);
    setHasCategoryColumn('category_ids' in r);
    setCategoryIds(Array.isArray(r.category_ids) ? (r.category_ids as string[]) : []);

    setEffects({
      ...DEFAULT_IMAGE_EFFECTS,
      effectNoise: Boolean(r.effect_noise),
      effectGrain: Boolean(r.effect_grain),
      effectSepia: Boolean(r.effect_sepia),
      effectVignette: Boolean(r.effect_vignette),
      sepiaIntensity: (r.sepia_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.sepiaIntensity,
      vignetteIntensity: (r.vignette_intensity as number) ?? DEFAULT_IMAGE_EFFECTS.vignetteIntensity,
      grainOpacity: (r.grain_opacity as number) ?? DEFAULT_IMAGE_EFFECTS.grainOpacity,
      effectBw: Boolean(r.effect_bw),
      effectBloom: Boolean(r.effect_bloom),
      effectLetterbox: Boolean(r.effect_letterbox),
      effectLightLeak: Boolean(r.effect_light_leak),
    });

    const next = { ...manual };
    LANGS.forEach(({ code }) => {
      next[code] = {
        title: (r[`title_${code}`] as string) || '',
        excerpt: (r[`excerpt_${code}`] as string) || '',
        content: (r[`content_${code}`] as string) || '',
      };
    });
    setManual(next);

    // La editare in lista formularul apare sub mărturia apăsată: derulăm acolo (nu sus). Fără listă, formularul e sus.
    window.setTimeout(() => {
      const slot = document.querySelector<HTMLElement>('[data-editor-slot="marturii"]');
      if (slot) (slot.previousElementSibling ?? slot).scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 150);
    // `manual` intenționat în afara listei: îl rescriem complet aici.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Ștergere
  const remove = useCallback(
    async (id: string, name: string) => {
      if (!window.confirm(`Ștergi definitiv mărturia „${name}"?`)) return;
      const sb = createClient();
      const doomedImage = items.find((it) => it.id === id)?.image_url;
      const { data: voices } = await sb.from('blog_custom_audio').select('audio_url').eq('blog_id', id);
      const { error } = await sb.from('testimonies').delete().eq('id', id);
      if (error) {
        say('err', `Nu am putut șterge: ${error.message}`);
        return;
      }
      void cleanupDeleted([doomedImage, ...((voices as { audio_url: string }[] | null) ?? []).map((v) => v.audio_url)]);
      say('ok', 'Mărturie ștearsă.');
      if (editingId === id) resetForm();
      await load();
    },
    [editingId, items, load, resetForm, say],
  );

  const filter = useAdminListFilter<Testimony>(
    items,
    useCallback((it: Testimony) => `${it.title} ${it.excerpt ?? ''} ${it.content}`, []),
  );

  // Pasul 2708004 — la editare, formularul se mută sub mărturia apăsată.
  const [editorSlot, setEditorSlot] = useState<HTMLElement | null>(null);
  const renderInSlot = (node: React.ReactNode) => {
    if (!editingInList) return node;
    return editorSlot ? createPortal(node, editorSlot) : null;
  };

  const sectionName = useMemo(
    () => (id: string) => sections.find((s) => s.id === id)?.name ?? '',
    [sections],
  );

  // ---- Lista grupata pe rubrici / capitole, cu ordinea aleasa de tine ----
  const OPEN_KEY = 'radikalAdminTestSecs';
  const [openSecs, setOpenSecs] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setOpenSecs(new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]') as string[]));
    } catch {
      /* nu conteaza */
    }
  }, []);
  const toggleSec = (id: string, open: boolean) =>
    setOpenSecs((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(Array.from(next)));
      } catch {
        /* nu conteaza */
      }
      return next;
    });
  const grouped = !filter.isFiltering;
  const byOrderAdmin = (a: Testimony, b: Testimony) =>
    (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''));
  const itemsOf = (secId: string) => items.filter((it) => (it.section_ids ?? []).includes(secId)).sort(byOrderAdmin);
  const deepCount = (sec: Section): number => itemsOf(sec.id).length + sections.filter((s) => s.parent_id === sec.id).reduce((n, c) => n + deepCount(c), 0);
  const deepHasEditing = (sec: Section): boolean =>
    Boolean(editingId) && (itemsOf(sec.id).some((x) => x.id === editingId) || sections.some((s) => s.parent_id === sec.id && deepHasEditing(s)));
  const noSection = items.filter((it) => !(it.section_ids ?? []).some((sid) => sections.some((s) => s.id === sid)));
  const editingInList = Boolean(editingId && (grouped ? items.some((it) => it.id === editingId) : filter.visible.some((it) => it.id === editingId)));

  /** Muta o marturie mai sus / mai jos in rubrica ei; ordinea se salveaza si se vede peste tot (cuprins, player, glisare). */
  const move = async (secId: string, id: string, dir: -1 | 1) => {
    const list = itemsOf(secId);
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    setItems((prev) =>
      prev.map((it) => {
        const k = next.findIndex((x) => x.id === it.id);
        return k >= 0 ? { ...it, sort_order: k } : it;
      }),
    );
    const sb = createClient();
    const results = await Promise.all(next.map((x, k) => sb.from('testimonies').update({ sort_order: k }).eq('id', x.id)));
    const bad = results.find((r) => r.error);
    if (bad?.error) {
      say('err', /sort_order|column/i.test(bad.error.message) ? 'Ordinea nu s-a salvat: rulează STEP_201226_ORDINE_MARTURII.sql în Supabase.' : `Ordinea nu s-a salvat: ${bad.error.message}`);
      void load();
    }
  };

  let slotTaken = false;
  const renderItem = (it: Testimony, pos?: { secId: string; index: number; count: number }) => {
    const takeSlot = editingId === it.id && !slotTaken;
    if (takeSlot) slotTaken = true;
    return (
      <li key={`${pos?.secId ?? 'x'}-${it.id}`} className="rounded-xl border border-black/10 p-4 dark:border-white/10" data-testid="admin-testimony" data-marturie-id={it.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 gap-3">
            {pos && (
              <div className="flex shrink-0 flex-col items-center gap-0.5">
                <button type="button" onClick={() => void move(pos.secId, it.id, -1)} disabled={pos.index === 0} aria-label="Mai sus" className="h-6 w-7 rounded border border-black/15 text-xs text-black/70 disabled:opacity-30 dark:border-white/15 dark:text-white/70" style={{ minHeight: 0, minWidth: 0 }}>
                  ▲
                </button>
                <span className="text-xs font-semibold tabular-nums text-black/60 dark:text-white/60">{String(pos.index).padStart(2, '0')}</span>
                <button type="button" onClick={() => void move(pos.secId, it.id, 1)} disabled={pos.index === pos.count - 1} aria-label="Mai jos" className="h-6 w-7 rounded border border-black/15 text-xs text-black/70 disabled:opacity-30 dark:border-white/15 dark:text-white/70" style={{ minHeight: 0, minWidth: 0 }}>
                  ▼
                </button>
              </div>
            )}
            <div className="min-w-0">
              <p data-no-translate className="font-semibold text-black dark:text-white">{it.title}</p>
                            {it.excerpt && <p data-no-translate className="mt-1 line-clamp-2 text-sm text-black/60 dark:text-white/60">{it.excerpt}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span className={`rounded-full px-2 py-0.5 ${it.published ? 'bg-green-500/15 text-green-700 dark:text-green-300' : 'bg-black/10 text-black/60 dark:bg-white/10 dark:text-white/60'}`}>
                  {it.published ? 'Publicat' : 'Ciornă'}
                </span>
                {!pos &&
                  (it.section_ids ?? []).map((sid) => (
                    <span key={sid} className="rounded-full bg-black/5 px-2 py-0.5 text-black/60 dark:bg-white/10 dark:text-white/60">
                      {sectionName(sid)}
                    </span>
                  ))}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => void startEdit(it.id)} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10">
              Editează
            </button>
            <button type="button" onClick={() => void remove(it.id, it.title)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400">
              Șterge
            </button>
          </div>
        </div>

        {/* Aici se deschide sertarul de editare pentru această mărturie */}
        {takeSlot && <div ref={setEditorSlot} data-editor-slot="marturii" className="mt-4" />}
      </li>
    );
  };

  const renderSection = (sec: Section, depth: number): React.ReactNode => {
    const list = itemsOf(sec.id);
    const kids = sections.filter((s) => s.parent_id === sec.id);
    const total = deepCount(sec);
    if (total === 0) return null;
    const editingHere = deepHasEditing(sec);
    return (
      <details
        key={sec.id}
        open={openSecs.has(sec.id) || editingHere}
        onToggle={(e) => {
          const o = (e.currentTarget as HTMLDetailsElement).open;
          if (!editingHere && o !== openSecs.has(sec.id)) toggleSec(sec.id, o);
        }}
        className={`rounded-xl border border-black/10 dark:border-white/10 ${depth === 0 ? 'bg-black/[0.02] dark:bg-white/[0.03]' : ''}`}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-semibold text-black dark:text-white [&::-webkit-details-marker]:hidden">
          <span data-no-translate>{sec.name}</span>
          <span className="rounded-full bg-black/[0.07] px-2 py-0.5 text-xs font-normal tabular-nums text-black/60 dark:bg-white/10 dark:text-white/60">{total}</span>
        </summary>
        <div className="grid gap-3 px-3 pb-3">
          {kids.map((k) => renderSection(k, depth + 1))}
          {list.length > 0 && <ul className="grid gap-3">{list.map((it, index) => renderItem(it, { secId: sec.id, index, count: list.length }))}</ul>}
        </div>
      </details>
    );
  };

  const inputClass =
    'w-full rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-black text-black dark:text-white px-3 py-2 text-sm outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors';
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wide text-black/60 dark:text-white/60 mb-1';

  if (tableMissing) {
    return (
      <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-sm text-black dark:text-white">
        <p className="mb-2 font-semibold">Tabelul mărturiilor nu există încă.</p>
        <p className="text-black/70 dark:text-white/70">
          Rulează <code className="rounded bg-black/10 px-1 dark:bg-black/40">STEP_2608003_MARTURII.sql</code> în
          Supabase → SQL Editor, apoi reîncarcă pagina.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Rubricile se gestioneaza aici, ca sa nu fie nevoie sa intri in baza de date. */}
      <div className="mb-6">
        <MarturiiSectionsAdmin onChanged={() => void load()} />
      </div>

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

      {renderInSlot(
        <>
          {editingId && (
            <div className="mb-4 rounded-lg bg-black/5 px-4 py-2 text-sm text-black/70 dark:bg-white/10 dark:text-white/70">
              Editezi o mărturie existentă. Apasă „Renunță&ldquo; ca să revii la creare.
            </div>
          )}

      {/* ============================ FORMULAR ============================ */}
      <form onSubmit={save} className="grid gap-4 mb-10">
        <div>
          <label className={labelClass}>Titlul mărturiei</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
            placeholder="Cum m-a găsit Dumnezeu"
          />
          {title.trim() && (
            <p className="mt-1 text-[11px] text-black/45 dark:text-white/45">
              Adresa paginii: <code>/marturii/{slugify(title)}</code>
            </p>
          )}
        </div>

        <div>
          <label className={labelClass}>Rezumat scurt (apare în listă)</label>
          <textarea
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            rows={2}
            className={`${inputClass} resize-none`}
            placeholder="Două-trei rânduri, cât să deschidă pofta de citit."
          />
        </div>

        <div>
          <label className={labelClass}>Textul mărturiei</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={10}
            className={`${inputClass} leading-relaxed`}
            placeholder="Se scrie în română. Restul limbilor se traduc automat, dacă nu scrii tu mai jos."
          />
        </div>

        {/* ---------------------- RUBRICILE ---------------------- */}
        <SectionTreePicker
          sections={sections}
          value={sectionIds}
          onChange={setSectionIds}
          emptyHint="Nu există încă nicio rubrică. Creează prima mai jos, în „Rubricile mărturiilor”."
        />

        {/* ---------------------- CATEGORIILE ---------------------- */}
        <CategoryField value={categoryIds} onChange={setCategoryIds} />

        {/* ---------------------- IMAGINEA ---------------------- */}
        <div className="rounded-xl border border-black/10 dark:border-white/10 p-4">
          <p className={labelClass}>Imaginea mărturiei</p>
          <ImageUpload currentImageUrl={imageUrl} onImageUploaded={setImageUrl} folder={storageFolder('marturie', title)} />

          {imageUrl && (
            <div className="mt-4">
              <ImageEffectsEditor
                title="Efecte pentru imagine"
                hint="Aceleași efecte ca la articole."
                imageUrl={imageUrl}
                value={effects}
                onChange={setEffects}
                previewAspect="16/9"
              />
            </div>
          )}
        </div>

        {/* --------------- TRADUCERILE SCRISE DE TINE --------------- */}
        <div className="rounded-xl border border-black/10 dark:border-white/10 p-4">
          <p className={labelClass}>Traducerea scrisă de tine (opțional)</p>
          <p className="mb-3 text-xs text-black/50 dark:text-white/50">
            Lași gol = traduce DeepL, ca până acum. Scrii ceva = se folosește exact textul tău,
            iar DeepL nici măcar nu mai este chemat. Așa nu plătești pentru limbile pe care le
            scrii singur.
          </p>

          <div className="mb-3 flex flex-wrap gap-2">
            {LANGS.map((l) => {
              const filled =
                manual[l.code].title.trim() ||
                manual[l.code].excerpt.trim() ||
                manual[l.code].content.trim();
              return (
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
                  {filled ? ' •' : ''}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3">
            <input
              type="text"
              value={manual[openLang].title}
              onChange={(e) =>
                setManual((m) => ({ ...m, [openLang]: { ...m[openLang], title: e.target.value } }))
              }
              className={inputClass}
              placeholder="Titlu — gol = automat"
            />
            <textarea
              value={manual[openLang].excerpt}
              onChange={(e) =>
                setManual((m) => ({ ...m, [openLang]: { ...m[openLang], excerpt: e.target.value } }))
              }
              rows={2}
              className={`${inputClass} resize-none`}
              placeholder="Rezumat — gol = automat"
            />
            <textarea
              value={manual[openLang].content}
              onChange={(e) =>
                setManual((m) => ({ ...m, [openLang]: { ...m[openLang], content: e.target.value } }))
              }
              rows={8}
              className={`${inputClass} leading-relaxed`}
              placeholder="Textul întreg — gol = automat"
            />
            {(manual[openLang].title || manual[openLang].excerpt || manual[openLang].content) && (
              <button
                type="button"
                onClick={() =>
                  setManual((m) => ({ ...m, [openLang]: { title: '', excerpt: '', content: '' } }))
                }
                className="justify-self-start rounded-lg border border-black/15 px-3 py-1.5 text-xs text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
              >
                Golește — lasă DeepL să traducă
              </button>
            )}
            <ManualTranslationTools
              code={openLang}
              langName={LANGS.find((l) => l.code === openLang)?.name ?? openLang}
              source={{ title, excerpt, content }}
              value={manual[openLang]}
              onChange={(v) => setManual((m) => ({ ...m, [openLang]: v }))}
              onNote={say}
            />
          </div>
        </div>

        {/* ---------------------- COMUTATOARE ---------------------- */}
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm text-black dark:text-white">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 accent-black dark:accent-white"
            />
            Publicat
          </label>

          <label className="flex items-center gap-2 text-sm text-black dark:text-white">
            <input
              type="checkbox"
              checked={isDynamic}
              onChange={(e) => setIsDynamic(e.target.checked)}
              className="h-4 w-4 accent-black dark:accent-white"
            />
            {'Are butonul „Ascultă mărturia"'}
          </label>
        </div>

        {/* ------------------------- AUDIO ------------------------- */}
        {/* Pasul 2708003 — aceleași două panouri ca la bloguri: vocea
            generată (cu descărcare) și înregistrarea ta, pe limbi. */}
        {editingItem ? (
          <div className="rounded-xl bg-neutral-900 p-4 [&_*]:text-white">
            <BlogAudioGenerator
              slug={`m-${editingItem.slug}`}
              title={title}
              text={content}
              language="ro"
              createdAt={editingItem.created_at}
              customAudioLangs={customAudioLangs}
              dynamic={isDynamic}
              manualTranslations={{ de: manual.de.content, en: manual.en.content, ru: manual.ru.content }}
            />
            <div className="mt-4">
              <CustomAudioManager blogId={editingItem.id} folder={storageFolder('marturie', editingItem.title)} onLangsChange={setCustomAudioLangs} />
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-black/15 bg-black/5 p-3 text-xs text-black/60 dark:border-white/15 dark:bg-white/5 dark:text-white/60">
            🎧 Salvează întâi mărturia. După aceea apar aici butonul „Generează audio&ldquo; și
            locul unde îți încarci propria înregistrare — cu descărcare pentru amândouă.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="btn-solid rounded-lg bg-black px-5 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {saving ? 'Se salvează…' : editingId ? 'Salvează modificările' : 'Creează mărturia'}
          </button>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-black/15 px-4 py-2 text-sm text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
            >
              Renunță
            </button>
          )}
        </div>

        {/* Raspunsul apare chiar langa buton, ca sa-l vezi fara sa derulezi la inceputul paginii. */}
        {note && (
          <p
            role="status"
            className={`mt-3 rounded-lg px-4 py-2 text-sm ${
              note.kind === 'ok'
                ? 'border border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300'
                : 'border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300'
            }`}
          >
            {note.text}
          </p>
        )}
      </form>
        </>,
      )}

      {/* ============================ LISTA ============================ */}
      <h3 className="mb-3 text-lg font-bold text-black dark:text-white">
        Toate mărturiile ({items.length})
      </h3>

      <AdminListFilterBar
        placeholder="Caută în mărturii…"
        search={filter.search}
        setSearch={filter.setSearch}
        year={filter.year}
        setYear={filter.setYear}
        month={filter.month}
        setMonth={filter.setMonth}
        years={filter.years}
        monthNames={filter.monthNames}
        totalCount={items.length}
        filteredCount={filter.filtered.length}
        isFiltering={filter.isFiltering}
        onReset={filter.reset}
      />

      {loading && items.length === 0 ? (
        <p className="text-sm text-black/50 dark:text-white/50">Se încarcă…</p>
      ) : (grouped ? items.length : filter.visible.length) === 0 ? (
        <p className="rounded-xl border border-black/10 p-6 text-center text-sm text-black/50 dark:border-white/10 dark:text-white/50">
          Nicio mărturie încă.
        </p>
      ) : grouped ? (
        <div className="grid gap-3" data-testid="admin-testimony-groups">
          {sections.filter((s) => !s.parent_id).map((s) => renderSection(s, 0))}
          {noSection.length > 0 && (
            <details className="rounded-xl border border-black/10 dark:border-white/10" open={openSecs.has('none') || noSection.some((x) => x.id === editingId)} onToggle={(e) => toggleSec('none', (e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-semibold text-black dark:text-white [&::-webkit-details-marker]:hidden">
                <span>Fără rubrică</span>
                <span className="rounded-full bg-black/[0.07] px-2 py-0.5 text-xs font-normal tabular-nums text-black/60 dark:bg-white/10 dark:text-white/60">{noSection.length}</span>
              </summary>
              <ul className="grid gap-3 px-3 pb-3">{noSection.map((it) => renderItem(it))}</ul>
            </details>
          )}
        </div>
      ) : (
        <ul className="grid gap-3">{filter.visible.map((it) => renderItem(it))}</ul>
      )}

      {!grouped && filter.hiddenCount > 0 && !filter.showAll && (
        <button
          type="button"
          onClick={() => filter.setShowAll(true)}
          className="mt-3 rounded-lg border border-black/15 px-4 py-2 text-sm text-black/70 transition-colors hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10"
        >
          Arată încă {filter.hiddenCount}
        </button>
      )}
    </div>
  );
}
