// Pasul 261026 — continutul notificarilor push: ce e nou, in ce limbi exista textul, traducerea lipsa si trimiterea.
// Textul din fiecare limba vine din (1) coloanele scrise de admin, (2) `translation_cache` (aceeasi cheie ca /api/translate) sau (3) DeepL, cand adminul cere.

import crypto from 'crypto';
import webpush from 'web-push';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  clip, shouldGroup, pickText, itemPayload, groupPayload, GROUP_WINDOW_MS, type PushPayload,
} from '@/lib/pushPlan';

export { clip };

export type PLang = 'de' | 'en' | 'ro' | 'ru';
export const PLANGS: PLang[] = ['de', 'en', 'ro', 'ru'];
export type Kind = 'blogs' | 'marturii' | 'reels' | 'verse' | 'andacht' | 'copii';

/** Optiunea din fereastra de notificari care controleaza acest tip (Andacht si Pentru copii tin de „Neue Blogs"). */
export const prefKind = (k: Kind): 'blogs' | 'marturii' | 'reels' | 'verse' => (k === 'andacht' || k === 'copii' ? 'blogs' : k);

export const HEAD: Record<Kind, Record<PLang, string>> = {
  andacht: { de: 'Neue Andacht', en: 'New devotion', ro: 'Meditație nouă', ru: '\u041d\u043e\u0432\u043e\u0435 \u0440\u0430\u0437\u043c\u044b\u0448\u043b\u0435\u043d\u0438\u0435' },
  copii: { de: 'Neu für Kinder', en: 'New for children', ro: 'Nou pentru copii', ru: '\u041d\u043e\u0432\u043e\u0435 \u0434\u043b\u044f \u0434\u0435\u0442\u0435\u0439' },
  blogs: { de: 'Neuer Blog', en: 'New blog', ro: 'Blog nou', ru: '\u041d\u043e\u0432\u0430\u044f \u0441\u0442\u0430\u0442\u044c\u044f' },
  marturii: { de: 'Neues Zeugnis', en: 'New testimony', ro: 'M\u0103rturie nou\u0103', ru: '\u041d\u043e\u0432\u043e\u0435 \u0441\u0432\u0438\u0434\u0435\u0442\u0435\u043b\u044c\u0441\u0442\u0432\u043e' },
  reels: { de: 'Neues Reel', en: 'New reel', ro: 'Reel nou', ru: '\u041d\u043e\u0432\u044b\u0439 \u0440\u0438\u043b\u0441' },
  verse: { de: 'Vers des Tages', en: 'Verse of the day', ro: 'Versetul zilei', ru: '\u0421\u0442\u0438\u0445 \u0434\u043d\u044f' },
};

export interface PushItem {
  kind: Kind;
  id: string;
  key: string;
  url: string;
  label: string;
  /** Textele in romana care se traduc */
  src: string[];
  /** Ce a scris adminul / ce exista deja pe randul din baza de date, pe limbi */
  manual: Partial<Record<PLang, string[]>>;
  compose: (parts: string[]) => string;
  /** Cand a fost publicat (published_at daca exista coloana, altfel created_at); fara data = fara perioada de gratie. */
  publishedAt?: string | null;
  /** Versetul se traduce singur la trimitere; restul asteapta aprobarea adminului. */
  autoTranslate?: boolean;
}

export interface ResolvedItem extends PushItem {
  texts: Record<PLang, string | null>;
  missing: PLang[];
}

const md5 = (s: string) => crypto.createHash('md5').update(s).digest('hex');

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

// ---------------------------------------------------------------------
// Ce e nou
// ---------------------------------------------------------------------
async function alreadySent(admin: SupabaseClient, kind: Kind, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data, error } = await admin.from('push_sent').select('item_id').eq('kind', kind).in('item_id', ids);
  if (error) throw new Error('push_sent');
  return new Set((data || []).map((r: { item_id: string }) => r.item_id));
}

export function berlinNow(): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

function manualFrom(row: Record<string, unknown>, field: string, ro: string): Partial<Record<PLang, string[]>> {
  const out: Partial<Record<PLang, string[]>> = {};
  for (const l of PLANGS) {
    const v = str(row[`${field}_${l}`]);
    // O „traducere" identica cu originalul romanesc nu e o traducere (salvarea automata veche).
    if (v && l !== 'ro' && v !== ro) out[l] = [v];
  }
  return out;
}

const WINDOW_MS = 3 * 24 * 3600 * 1000;
const MAX_PER_KIND = 60;

const publishedAtOf = (row: Record<string, unknown>) => str(row.published_at) || str(row.created_at) || null;

/**
 * Randurile publicate recent si inca neanuntate. „Recent" = de la publicare (`published_at`, pus de triggerul din
 * STEP_201226_PUSH_PUBLISHED_AT.sql), asa ca o ciorna veche publicata azi pleaca, iar o simpla editare nu. Fara coloana
 * (SQL-ul inca nerulat) se foloseste `created_at`.
 */
async function recentPublished(
  admin: SupabaseClient, table: string, since: string, kinds?: string[],
): Promise<Record<string, unknown>[]> {
  const base = () => {
    const q = admin.from(table).select('*').eq('published', true);
    return kinds ? q.in('kind', kinds) : q;
  };
  const withPublishedAt = await base()
    .or(`published_at.gte.${since},and(published_at.is.null,created_at.gte.${since})`)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(MAX_PER_KIND);
  if (!withPublishedAt.error) return (withPublishedAt.data || []) as Record<string, unknown>[];
  const plain = await base().gte('created_at', since).order('created_at', { ascending: false }).limit(MAX_PER_KIND);
  return (plain.data || []) as Record<string, unknown>[];
}

export async function collectItems(admin: SupabaseClient): Promise<PushItem[]> {
  const items: PushItem[] = [];
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  const blogs = await recentPublished(admin, 'blog_posts', since);
  const bDone = await alreadySent(admin, 'blogs', blogs.map((b) => String(b.id)));
  for (const b of blogs) {
    if (bDone.has(String(b.id)) || !b.slug) continue;
    items.push({
      kind: 'blogs', id: String(b.id), key: `blogs:${b.id}`, url: `/blogs/${b.slug}`, label: str(b.title),
      src: [str(b.title)], manual: manualFrom(b, 'title', str(b.title)), compose: (p) => clip(p[0]),
      publishedAt: publishedAtOf(b),
    });
  }

  const tests = await recentPublished(admin, 'testimonies', since);
  const tDone = await alreadySent(admin, 'marturii', tests.map((b) => String(b.id)));
  for (const b of tests) {
    if (tDone.has(String(b.id)) || !b.slug) continue;
    items.push({
      kind: 'marturii', id: String(b.id), key: `marturii:${b.id}`, url: `/marturii/${b.slug}`, label: str(b.title),
      src: [str(b.title)], manual: manualFrom(b, 'title', str(b.title)), compose: (p) => clip(p[0]),
      publishedAt: publishedAtOf(b),
    });
  }

  const reels = await recentPublished(admin, 'reels', since);
  const rDone = await alreadySent(admin, 'reels', reels.map((b) => String(b.id)));
  for (const r of reels) {
    if (rDone.has(String(r.id))) continue;
    items.push({
      kind: 'reels', id: String(r.id), key: `reels:${r.id}`, url: '/blogs?reels=1', label: clip(str(r.content), 60),
      src: [str(r.content)], manual: manualFrom(r, 'content', str(r.content)), compose: (p) => clip(p[0]),
      publishedAt: publishedAtOf(r),
    });
  }

  const devotions = await recentPublished(admin, 'content_items', since, ['andacht', 'copii']);
  const dAndacht = await alreadySent(admin, 'andacht', devotions.filter((d) => d.kind === 'andacht').map((d) => String(d.id)));
  const dCopii = await alreadySent(admin, 'copii', devotions.filter((d) => d.kind === 'copii').map((d) => String(d.id)));
  for (const d of devotions) {
    const kind: Kind = d.kind === 'copii' ? 'copii' : 'andacht';
    if ((kind === 'andacht' ? dAndacht : dCopii).has(String(d.id)) || !d.slug) continue;
    items.push({
      kind, id: String(d.id), key: `${kind}:${d.id}`, url: `/${kind}/a/${d.slug}`, label: str(d.title),
      src: [str(d.title)], manual: manualFrom(d, 'title', str(d.title)), compose: (p) => clip(p[0]),
      publishedAt: publishedAtOf(d),
    });
  }

  const { date, hour } = berlinNow();
  if (hour >= 7) {
    const vDone = await alreadySent(admin, 'verse', [date]);
    if (!vDone.has(date)) {
      const { data: v } = await admin.from('daily_verses').select('*').eq('for_day', date).eq('published', true).maybeSingle();
      if (v) {
        const manual: Partial<Record<PLang, string[]>> = {};
        for (const l of PLANGS) {
          if (l === 'ro') continue;
          const c = str(v[`content_${l}`]);
          if (c) manual[l] = [c, str(v[`reference_${l}`]) || str(v.reference_ro)];
        }
        items.push({
          kind: 'verse', id: date, key: `verse:${date}`, url: '/verset', label: clip(str(v.content_ro), 60),
          src: [str(v.content_ro), str(v.reference_ro)], manual,
          compose: (p) => clip(`${p[0]}${p[1] ? ` \u2014 ${p[1]}` : ''}`, 140),
          autoTranslate: true,
        });
      }
    }
  }
  return items;
}

// ---------------------------------------------------------------------
// Textul pe limbi
// ---------------------------------------------------------------------
async function cacheLookup(admin: SupabaseClient, texts: string[], lang: PLang): Promise<(string | null)[]> {
  const hashes = texts.map((t) => (t ? md5(t) : ''));
  const wanted = hashes.filter(Boolean);
  if (!wanted.length) return texts.map(() => null);
  const { data } = await admin.from('translation_cache').select('original_text_hash, translated_text')
    .eq('source_lang', 'ro').eq('target_lang', lang).in('original_text_hash', wanted);
  const map = new Map((data || []).map((r: { original_text_hash: string; translated_text: string }) => [r.original_text_hash, r.translated_text]));
  return hashes.map((h) => (h ? map.get(h) ?? null : null));
}

export async function resolveItem(admin: SupabaseClient, item: PushItem): Promise<ResolvedItem> {
  const texts = {} as Record<PLang, string | null>;
  const missing: PLang[] = [];
  for (const l of PLANGS) {
    if (l === 'ro') {
      texts.ro = item.compose(item.src);
      continue;
    }
    const manual = item.manual[l];
    let parts: (string | null)[];
    if (manual && manual[0]) {
      parts = item.src.map((_, i) => manual[i] || null);
      // referinta lipsa (verset): ramane cea romaneasca
      if (item.kind === 'verse' && !parts[1]) parts[1] = item.src[1] || '';
    } else {
      parts = await cacheLookup(admin, item.src, l);
      // un text sursa gol nu cere traducere
      parts = parts.map((p, i) => (p === null && !item.src[i] ? '' : p));
    }
    if (parts.every((p) => p !== null)) texts[l] = item.compose(parts as string[]);
    else {
      texts[l] = null;
      missing.push(l);
    }
  }
  return { ...item, texts, missing };
}

/** Traduce prin DeepL ce lipseste, o cerere pe limba pentru toate elementele (ramane in `translation_cache`). */
export async function translateMissingBatch(admin: SupabaseClient, items: ResolvedItem[]): Promise<void> {
  const key = process.env.DEEPL_API_KEY;
  if (!key) return;
  for (const l of PLANGS) {
    if (l === 'ro') continue;
    const needed = new Set<string>();
    for (const it of items) if (it.missing.includes(l)) for (const t of it.src) if (t) needed.add(t);
    const list = [...needed];
    for (let i = 0; i < list.length; i += 40) {
      const chunk = list.slice(i, i + 40);
      try {
        const res = await fetch('https://api.deepl.com/v2/translate', {
          method: 'POST',
          headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunk, target_lang: l.toUpperCase(), source_lang: 'RO' }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { translations?: { text: string }[] };
        const out = data.translations ?? [];
        const rows = chunk
          .map((original, idx) => ({ original, tr: out[idx]?.text }))
          .filter((r) => r.tr)
          .map((r) => ({
            original_text_hash: md5(r.original),
            source_lang: 'ro',
            target_lang: l,
            original_text: r.original.slice(0, 1000),
            translated_text: r.tr,
            updated_at: new Date().toISOString(),
          }));
        if (rows.length) await admin.from('translation_cache').upsert(rows, { onConflict: 'original_text_hash,source_lang,target_lang' });
      } catch {
        /* DeepL indisponibil: elementul pleaca dupa perioada de gratie cu textul disponibil */
      }
    }
  }
}

// ---------------------------------------------------------------------
// Trimiterea
// ---------------------------------------------------------------------
export function setupWebPush(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:radikal@radikal.blog', pub, priv);
  return true;
}

interface Sub { id: string; endpoint: string; p256dh: string; auth: string; lang: string }

/** Toti abonatii care vor tipul acesta (paginat: PostgREST taie la 1000 de randuri). */
async function loadSubs(admin: SupabaseClient, kind: Kind): Promise<Sub[]> {
  const out: Sub[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth, lang')
      .contains('prefs', { [prefKind(kind)]: true }).order('id').range(from, from + PAGE - 1);
    if (error) throw new Error('push_subscriptions');
    out.push(...((data || []) as Sub[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

const langOf = (s: Sub): PLang => ((PLANGS as string[]).includes(s.lang) ? (s.lang as PLang) : 'de');

/** Trimite cate o notificare fiecarui abonat (cate 25 deodata); 404/410 = abonare moarta. */
async function deliver(subs: Sub[], payloadFor: (lang: PLang) => PushPayload, dead: Set<string>, errors: string[]): Promise<number> {
  let sent = 0;
  const live = subs.filter((s) => !dead.has(s.id));
  for (let i = 0; i < live.length; i += 25) {
    await Promise.all(live.slice(i, i + 25).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payloadFor(langOf(s))),
          { TTL: 60 * 60 * 12 },
        );
        sent += 1;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.add(s.id);
        else errors.push(`${code ?? '?'} ${(e as Error).message?.slice(0, 120) ?? ''}`.trim());
      }
    }));
  }
  return sent;
}

export interface SendReport { sent: number; removed: number; errors: string[]; mode: 'single' | 'group' }

/**
 * Trimite elementele gata ale unui tip. Fiecare element se „rezerva" intai in `push_sent` (doua rulari simultane nu pot
 * anunta acelasi lucru de doua ori). Peste 3 elemente in 10 minute pleaca o singura notificare grupata cu totalul.
 */
export async function sendKind(admin: SupabaseClient, kind: Kind, items: ResolvedItem[]): Promise<Record<string, SendReport>> {
  const report: Record<string, SendReport> = {};
  if (!items.length) return report;

  const claim = await admin.from('push_sent')
    .upsert(items.map((i) => ({ kind, item_id: i.id })), { onConflict: 'kind,item_id', ignoreDuplicates: true })
    .select('item_id');
  if (claim.error) throw new Error('push_sent');
  const got = new Set((claim.data || []).map((r: { item_id: string }) => r.item_id));
  const mine = items.filter((i) => got.has(i.id));
  if (!mine.length) return report;

  const since = new Date(Date.now() - GROUP_WINDOW_MS).toISOString();
  const recent = await admin.from('push_sent').select('item_id', { count: 'exact', head: true }).eq('kind', kind).gte('sent_at', since);
  const total = Math.max(recent.error ? 0 : recent.count ?? 0, mine.length);
  const group = shouldGroup(kind, total);

  const subs = await loadSubs(admin, kind).catch(async (e) => {
    await admin.from('push_sent').delete().eq('kind', kind).in('item_id', mine.map((i) => i.id));
    throw e;
  });
  const dead = new Set<string>();
  const unclaim: string[] = [];

  if (group) {
    const errors: string[] = [];
    const sent = await deliver(subs, (lang) => groupPayload(kind, total, mine.map((i) => pickText(i.texts, lang)), lang), dead, errors);
    if (subs.length > 0 && sent === 0 && dead.size < subs.length) unclaim.push(...mine.map((i) => i.id));
    for (const it of mine) report[it.key] = { sent, removed: dead.size, errors: errors.slice(0, 3), mode: 'group' };
  } else {
    for (const it of mine) {
      const errors: string[] = [];
      const before = dead.size;
      const sent = await deliver(subs, (lang) => itemPayload(kind, it.id, HEAD[kind][lang], pickText(it.texts, lang), it.url), dead, errors);
      if (subs.length > 0 && sent === 0 && dead.size < subs.length) unclaim.push(it.id);
      report[it.key] = { sent, removed: dead.size - before, errors: errors.slice(0, 3), mode: 'single' };
    }
  }

  const deadIds = [...dead];
  for (let i = 0; i < deadIds.length; i += 200) await admin.from('push_subscriptions').delete().in('id', deadIds.slice(i, i + 200));
  // Nimeni nu a primit nimic (eroare temporara): se elibereaza ca urmatoarea rulare sa reincerce.
  if (unclaim.length) await admin.from('push_sent').delete().eq('kind', kind).in('item_id', unclaim);
  return report;
}
