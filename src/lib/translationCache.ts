'use client';

// Traducerea pe care o vad cititorii (tabelul `translation_cache`), citita si corectata din admin, fara DeepL.

import { createClient } from '@/lib/supabase';

export interface ReaderTranslation {
  text: string;
  updatedAt: string | null;
}

async function call<T>(payload: Record<string, unknown>): Promise<T> {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token ?? '';
  const res = await fetch('/api/translation-cache', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof json?.error === 'string' ? json.error : `raspuns ${res.status}`);
  return json as T;
}

/** Traducerile deja existente ale unui text (pe limbi). Nu costa nimic. */
export async function fetchReaderTranslations(text: string, sourceLang: string): Promise<Record<string, ReaderTranslation>> {
  const out = await call<{ translations: Record<string, ReaderTranslation> }>({ action: 'get', text, sourceLang });
  return out.translations ?? {};
}

/** Sterge traducerea din baza de date: cititorii vor cere una noua de la DeepL la urmatoarea deschidere. */
export async function deleteReaderTranslation(text: string, sourceLang: string, targetLang: string): Promise<void> {
  await call({ action: 'delete', text, sourceLang, targetLang });
  clearLocalCache();
}

function clearLocalCache() {
  // Pe acest dispozitiv, traducerea veche ar mai ramane in memoria locala a site-ului.
  try {
    localStorage.removeItem('radikal-translation-cache');
    sessionStorage.removeItem('radikal-translation-cache');
  } catch {
    /* ignora */
  }
}

/** Salveaza traducerea corectata de tine: de acum o vad cititorii. */
export async function saveReaderTranslation(text: string, sourceLang: string, targetLang: string, translated: string): Promise<void> {
  await call({ action: 'save', text, sourceLang, targetLang, translated });
  clearLocalCache();
}
