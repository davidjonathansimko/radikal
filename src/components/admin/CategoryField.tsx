'use client';

// Pasul 2210003 — alegerea categoriilor pentru marturii, Andacht, Pentru copii si Reels
// (blogurile au deja selectorul lor in pagina de admin).
// Pasul 2911000 — `allowCreate`: o categorie noua se poate adauga chiar de aici. Se traduce automat (DeepL)
// si intra in acelasi tabel ca restul, deci apare imediat si la bloguri.

import React, { useCallback, useEffect, useState } from 'react';
import CategoryPicker from '@/components/CategoryPicker';
import { fetchCategories, slugifyCategory, type Category } from '@/lib/categories';
import { getSupabaseClient } from '@/lib/supabase';

interface Props {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Arata si campul „Categorie nouă". */
  allowCreate?: boolean;
}

async function translateName(name: string, target: string): Promise<string> {
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: name, targetLang: target, sourceLang: 'ro' }),
    });
    if (!res.ok) return name;
    const json = await res.json();
    const raw = json.translatedText ?? json.translation ?? json.text;
    return String(Array.isArray(raw) ? raw[0] : raw || name).trim() || name;
  } catch {
    return name;
  }
}

export default function CategoryField({ value, onChange, allowCreate = false }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const reload = useCallback(async () => {
    const c = await fetchCategories();
    setCategories(c);
    return c;
  }, []);

  useEffect(() => {
    let alive = true;
    void fetchCategories().then((c) => alive && setCategories(c));
    return () => {
      alive = false;
    };
  }, []);

  const create = async () => {
    const name = newName.trim();
    if (!name || busy) return;
    setBusy(true);
    setMsg('');
    try {
      const same = categories.find((c) => (c.name_ro ?? '').trim().toLowerCase() === name.toLowerCase());
      if (same) {
        if (!value.includes(same.id)) onChange([...value, same.id]);
        setNewName('');
        setMsg('Categoria există deja: am bifat-o.');
        return;
      }
      const [de, en, ru] = await Promise.all([translateName(name, 'de'), translateName(name, 'en'), translateName(name, 'ru')]);
      const slug = slugifyCategory(de || name) || slugifyCategory(name);
      const sort = Math.max(0, ...categories.map((c) => c.sort_order ?? 0)) + 1;
      const { data, error } = await getSupabaseClient()
        .from('categories')
        .insert({ slug, name_de: de, name_en: en, name_ro: name, name_ru: ru, sort_order: sort })
        .select('id')
        .single();
      if (error || !data) {
        const existing = error?.code === '23505' ? categories.find((c) => c.slug === slug) : null;
        if (existing) {
          if (!value.includes(existing.id)) onChange([...value, existing.id]);
          setNewName('');
          setMsg('Categoria există deja: am bifat-o.');
        } else {
          setMsg(`Nu am putut adăuga categoria: ${error?.message ?? 'eroare'}`);
        }
        return;
      }
      await reload();
      onChange([...value, (data as { id: string }).id]);
      setNewName('');
      setMsg(`Categoria „${name}” a fost adăugată (DE: ${de}, EN: ${en}, RU: ${ru}). Apare și la bloguri.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-black/10 p-4 dark:border-white/10">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
        Categorii
      </p>
      <CategoryPicker
        categories={categories}
        value={value}
        onChange={onChange}
        lang="ro"
        placeholder="Caută o categorie…"
      />

      {allowCreate && (
        <div className="mt-4 border-t border-black/10 pt-3 dark:border-white/10">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
            Categorie nouă (în română)
          </label>
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void create();
                }
              }}
              placeholder="de exemplu: Rugăciune"
              className="min-w-0 flex-1 rounded-lg border border-black/15 bg-white px-3 py-2 text-sm text-black outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-white dark:focus:border-white/40"
            />
            <button
              type="button"
              onClick={() => void create()}
              disabled={busy || !newName.trim()}
              className="btn-solid shrink-0 rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-black"
            >
              {busy ? '…' : 'Adaugă'}
            </button>
          </div>
          {msg && <p className="mt-2 text-xs text-black/60 dark:text-white/60" role="status">{msg}</p>}
        </div>
      )}
    </div>
  );
}
