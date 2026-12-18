// Traducerile pe care le vad cititorii, citite si corectate din admin, FARA sa chemam DeepL.
//
// Cititorul vede traducerea salvata in `translation_cache` (cheia: md5 al textului original, limba sursa, limba tinta).
// Aici o cautam dupa aceeasi cheie, ca adminul sa vada exact acelasi text, sa-l corecteze (de ex. „părinte" -> „tata")
// si sa-l salveze la loc. Nu se plateste nimic: DeepL nu e chemat niciodata din aceasta ruta.

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const LANGS = ['ro', 'de', 'en', 'ru'];

const md5 = (t: string) => crypto.createHash('md5').update(t).digest('hex');

export async function POST(request: NextRequest) {
  if (!supabaseUrl || !serviceKey) return NextResponse.json({ error: 'Supabase nu este configurat.' }, { status: 500 });
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return NextResponse.json({ error: 'Autentificare lipsă.' }, { status: 401 });
  const { data: userData, error: userError } = await db.auth.getUser(token);
  const role = (userData?.user?.app_metadata as { role?: string } | undefined)?.role;
  if (userError || !userData?.user || role !== 'admin') {
    return NextResponse.json({ error: 'Doar administratorul poate face asta.' }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const action: string = body?.action || '';
  const text: string = typeof body?.text === 'string' ? body.text : '';
  const sourceLang: string = LANGS.includes(body?.sourceLang) ? body.sourceLang : 'ro';
  if (!text.trim()) return NextResponse.json({ error: 'Lipsește textul original.' }, { status: 400 });
  const hash = md5(text);

  if (action === 'get') {
    const { data, error } = await db
      .from('translation_cache')
      .select('target_lang, translated_text, updated_at')
      .eq('original_text_hash', hash)
      .eq('source_lang', sourceLang);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const translations: Record<string, { text: string; updatedAt: string | null }> = {};
    for (const r of data ?? []) translations[r.target_lang] = { text: r.translated_text, updatedAt: r.updated_at ?? null };
    return NextResponse.json({ translations });
  }

  if (action === 'save') {
    const targetLang: string = body?.targetLang;
    const translated: string = typeof body?.translated === 'string' ? body.translated : '';
    if (!LANGS.includes(targetLang) || targetLang === sourceLang) return NextResponse.json({ error: 'Limbă nevalidă.' }, { status: 400 });
    if (!translated.trim()) return NextResponse.json({ error: 'Traducerea nu poate fi goală.' }, { status: 400 });
    const { error } = await db.from('translation_cache').upsert(
      {
        original_text_hash: hash,
        source_lang: sourceLang,
        target_lang: targetLang,
        original_text: text.substring(0, 1000),
        translated_text: translated,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'original_text_hash,source_lang,target_lang' },
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (action === 'delete') {
    const targetLang: string = body?.targetLang;
    if (!LANGS.includes(targetLang) || targetLang === sourceLang) return NextResponse.json({ error: 'Limbă nevalidă.' }, { status: 400 });
    const { error } = await db
      .from('translation_cache')
      .delete()
      .eq('original_text_hash', hash)
      .eq('source_lang', sourceLang)
      .eq('target_lang', targetLang);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Acțiune necunoscută.' }, { status: 400 });
}
