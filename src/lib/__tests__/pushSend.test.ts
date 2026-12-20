/**
 * Pasul 201226 — trimiterea notificarilor push: dedupe, grupare, preferinte, limba, abonari moarte.
 * Baza de date e un fals in memorie; web-push e simulat (nu pleaca nimic real).
 */

import webpush from 'web-push';
import { sendKind, type ResolvedItem, type Kind } from '@/lib/pushContent';

jest.mock('web-push', () => ({
  __esModule: true,
  default: { sendNotification: jest.fn(), setVapidDetails: jest.fn() },
}));

type Row = Record<string, any>;

function makeAdmin(db: Record<string, Row[]>) {
  const run = (q: any) => {
    const rows = db[q.table];
    const hit = (r: Row) => q.filters.every((f: (r: Row) => boolean) => f(r));
    if (q.op === 'upsert') {
      const inserted: Row[] = [];
      for (const r of q.rows) {
        if (rows.some((x) => x.kind === r.kind && x.item_id === r.item_id)) continue;
        const row = { ...r, sent_at: new Date().toISOString() };
        rows.push(row);
        inserted.push(row);
      }
      return { data: inserted, error: null };
    }
    if (q.op === 'delete') {
      db[q.table] = rows.filter((r) => !hit(r));
      return { data: null, error: null };
    }
    const found = rows.filter(hit);
    if (q.head) return { data: null, count: found.length, error: null };
    return { data: q.rg ? found.slice(q.rg[0], q.rg[1] + 1) : found, error: null };
  };
  const from = (table: string) => {
    const q: any = { table, op: 'select', filters: [] };
    q.select = (_c?: string, o?: { head?: boolean }) => { q.head = Boolean(o?.head); return q; };
    q.upsert = (rows: Row[]) => { q.op = 'upsert'; q.rows = rows; return q; };
    q.delete = () => { q.op = 'delete'; return q; };
    q.eq = (c: string, v: unknown) => { q.filters.push((r: Row) => r[c] === v); return q; };
    q.in = (c: string, vs: unknown[]) => { q.filters.push((r: Row) => vs.includes(r[c])); return q; };
    q.gte = (c: string, v: string) => { q.filters.push((r: Row) => r[c] >= v); return q; };
    q.contains = (c: string, o: Row) => { q.filters.push((r: Row) => Object.entries(o).every(([k, v]) => r[c][k] === v)); return q; };
    q.order = () => q;
    q.range = (a: number, b: number) => { q.rg = [a, b]; return q; };
    q.then = (res: (v: unknown) => unknown) => Promise.resolve(run(q)).then(res);
    return q;
  };
  return { from } as any;
}

const sub = (id: string, lang: string, prefs: Row = { marturii: true }): Row => ({
  id, endpoint: `https://push.example/${id}`, p256dh: 'p', auth: 'a', lang, prefs,
});

function item(kind: Kind, id: string, title: string): ResolvedItem {
  return {
    kind, id, key: `${kind}:${id}`, url: `/x/${id}`, label: title, src: [title], manual: {}, compose: (p) => p[0],
    texts: { ro: title, de: `${title} DE`, en: `${title} EN`, ru: null }, missing: ['ru'],
  };
}

const send = webpush.sendNotification as jest.Mock;
const payloads = () => send.mock.calls.map((c) => ({ endpoint: c[0].endpoint as string, ...JSON.parse(c[1]) }));

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({ statusCode: 201 });
});

describe('sendKind', () => {
  it('trimite cate o notificare pe abonat, in limba lui, doar celor cu preferinta pornita', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de'), sub('s2', 'en'), sub('s3', 'ru'), sub('off', 'de', { marturii: false })] };
    const report = await sendKind(makeAdmin(db), 'marturii', [item('marturii', 'a', 'Titlu')]);

    const p = payloads();
    expect(p.map((x) => x.endpoint).sort()).toEqual(['https://push.example/s1', 'https://push.example/s2', 'https://push.example/s3']);
    expect(p.find((x) => x.endpoint.endsWith('s1'))).toMatchObject({ title: 'Neues Zeugnis', body: 'Titlu DE', group: false, tag: 'radikal-marturii-a' });
    expect(p.find((x) => x.endpoint.endsWith('s2'))).toMatchObject({ title: 'New testimony', body: 'Titlu EN' });
    // fara text rusesc: cade pe germana
    expect(p.find((x) => x.endpoint.endsWith('s3'))).toMatchObject({ body: 'Titlu DE' });
    expect(report['marturii:a']).toMatchObject({ sent: 3, mode: 'single' });
  });

  it('nu trimite de doua ori acelasi element', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de')] };
    const admin = makeAdmin(db);
    await sendKind(admin, 'marturii', [item('marturii', 'a', 'Titlu')]);
    send.mockClear();
    const again = await sendKind(admin, 'marturii', [item('marturii', 'a', 'Titlu')]);
    expect(send).not.toHaveBeenCalled();
    expect(again).toEqual({});
  });

  it('doua rulari simultane anunta elementul o singura data', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de')] };
    const admin = makeAdmin(db);
    await Promise.all([
      sendKind(admin, 'marturii', [item('marturii', 'a', 'Titlu')]),
      sendKind(admin, 'marturii', [item('marturii', 'a', 'Titlu')]),
    ]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('10 elemente deodata => o singura notificare grupata per abonat', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de'), sub('s2', 'ro')] };
    const items = Array.from({ length: 10 }, (_, i) => item('marturii', `m${i}`, `Titlu ${i}`));
    const report = await sendKind(makeAdmin(db), 'marturii', items);

    const p = payloads();
    expect(p).toHaveLength(2);
    expect(p.find((x) => x.endpoint.endsWith('s1'))).toMatchObject({ title: '10 neue Zeugnisse', group: true, url: '/marturii', tag: 'radikal-marturii-group', renotify: false });
    expect(p.find((x) => x.endpoint.endsWith('s2'))).toMatchObject({ title: '10 mărturii noi' });
    expect(Object.keys(report)).toHaveLength(10);
    expect(db.push_sent).toHaveLength(10);
  });

  it('al 4-lea element in 10 minute devine grup cu totalul', async () => {
    const admin = makeAdmin({ push_sent: [], push_subscriptions: [sub('s1', 'de')] });
    for (let i = 0; i < 3; i++) await sendKind(admin, 'marturii', [item('marturii', `m${i}`, `T${i}`)]);
    expect(payloads().every((x) => !x.group)).toBe(true);

    send.mockClear();
    await sendKind(admin, 'marturii', [item('marturii', 'm3', 'T3')]);
    expect(payloads()).toHaveLength(1);
    expect(payloads()[0]).toMatchObject({ title: '4 neue Zeugnisse', group: true });
  });

  it('versetul nu se grupeaza si tipurile nu se amesteca', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de', { verse: true, blogs: true })] };
    const admin = makeAdmin(db);
    await sendKind(admin, 'verse', [item('verse', '2026-12-20', 'Vers')]);
    expect(payloads()[0]).toMatchObject({ title: 'Vers des Tages', group: false });
    send.mockClear();
    await sendKind(admin, 'blogs', [item('blogs', 'b1', 'Blog')]);
    expect(payloads()[0]).toMatchObject({ title: 'Neuer Blog', group: false });
  });

  it('sterge abonarile moarte (410) si nu le mai incearca', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('ok', 'de'), sub('dead', 'de')] };
    send.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith('dead')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      return { statusCode: 201 };
    });
    const report = await sendKind(makeAdmin(db), 'marturii', [item('marturii', 'a', 'A'), item('marturii', 'b', 'B')]);
    expect(db.push_subscriptions.map((s) => s.id)).toEqual(['ok']);
    expect(send.mock.calls.filter((c) => c[0].endpoint.endsWith('dead'))).toHaveLength(1);
    expect(report['marturii:a']).toMatchObject({ sent: 1, removed: 1 });
  });

  it('daca nimeni nu a primit nimic (eroare temporara), elementul ramane de trimis', async () => {
    const db = { push_sent: [], push_subscriptions: [sub('s1', 'de')] };
    send.mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 503 }));
    await sendKind(makeAdmin(db), 'marturii', [item('marturii', 'a', 'A')]);
    expect(db.push_sent).toHaveLength(0);
  });

  it('fara abonati elementul se marcheaza ca anuntat', async () => {
    const db = { push_sent: [], push_subscriptions: [] };
    await sendKind(makeAdmin(db), 'marturii', [item('marturii', 'a', 'A')]);
    expect(db.push_sent).toHaveLength(1);
  });
});
