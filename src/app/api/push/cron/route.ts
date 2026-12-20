// Pasul 261026 — trimite notificarile push.
//
// GET  (Authorization: Bearer <CRON_SECRET>, pus singur de Vercel Cron) -> trimite ce e gata
// POST (admin sau CRON_SECRET), body { action }:
//   'preview'   -> ce e nou si in ce limbi exista textul
//   'translate' -> traduce prin DeepL ce lipseste (ramane in cache), apoi arata din nou lista
//   'send'      -> traduce ce lipseste si trimite tot ce e gata (implicit)
//
// Un articol / reel / marturie / andacht nou pleaca imediat ce are textul in toate limbile (DeepL completeaza ce lipseste).
// Daca DeepL nu e disponibil, dupa 10 minute pleaca oricum, cu textul care exista. Versetul zilei pleaca dupa 07:00 (Berlin).
// `push_sent` tine minte ce a plecat; peste 3 elemente de acelasi tip in 10 minute pleaca o singura notificare grupata.

import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { getAdminClient, getUserFromRequest } from '@/lib/serverSupabase';
import { collectItems, resolveItem, translateMissingBatch, sendKind, setupWebPush, PLANGS, type Kind, type ResolvedItem, type SendReport } from '@/lib/pushContent';
import { isDue } from '@/lib/pushPlan';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const view = (it: ResolvedItem) => ({ key: it.key, kind: it.kind, label: it.label, texts: it.texts, missing: it.missing });

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return run('send');
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    const admin = getAdminClient();
    const user = admin ? await getUserFromRequest(admin, req) : null;
    if (!user?.isAdmin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  let action: string = 'send';
  try {
    const body = await req.json();
    if (typeof body?.action === 'string') action = body.action;
  } catch {
    /* fara corp: trimite */
  }
  return run(action === 'preview' || action === 'translate' ? action : 'send');
}

async function run(action: 'send' | 'preview' | 'translate') {
  const admin = getAdminClient();
  if (!admin || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 });
  }
  setupWebPush();

  const items = await collectItems(admin).catch(() => null);
  if (!items) return NextResponse.json({ error: 'run STEP_261026A_PUSH.sql' }, { status: 503 });

  let resolved: ResolvedItem[] = [];
  for (const it of items) resolved.push(await resolveItem(admin, it));

  // Traducerea lipsa (DeepL, o cerere pe limba): la trimitere pentru tot ce nu are textul in toate limbile
  if ((action === 'translate' || action === 'send') && resolved.some((r) => r.missing.length)) {
    await translateMissingBatch(admin, resolved.filter((r) => r.missing.length));
    const next: ResolvedItem[] = [];
    for (const it of resolved) next.push(it.missing.length ? await resolveItem(admin, it) : it);
    resolved = next;
  }

  const now = Date.now();
  const ready = resolved.filter((r) => r.missing.length === 0);
  const pending = resolved.filter((r) => r.missing.length > 0);
  // Ce nu s-a putut traduce nu ramane blocat: dupa perioada de gratie pleaca cu textul disponibil (limba abonatului -> DE -> RO).
  const due = pending.filter((r) => isDue(r.publishedAt, now));

  const report: Record<string, SendReport> = {};
  if (action === 'send') {
    const byKind = new Map<Kind, ResolvedItem[]>();
    for (const it of [...ready, ...due]) byKind.set(it.kind, [...(byKind.get(it.kind) ?? []), it]);
    for (const [kind, list] of byKind) Object.assign(report, await sendKind(admin, kind, list));
  }

  const sentKeys = Object.keys(report);
  const waiting = action === 'send' ? pending.filter((r) => !due.includes(r)) : pending;
  return NextResponse.json({
    ok: true,
    action,
    langs: PLANGS,
    items: resolved.length,
    sent: sentKeys,
    ready: action === 'send' ? [] : ready.map(view),
    pending: waiting.map(view),
    report,
  });
}

