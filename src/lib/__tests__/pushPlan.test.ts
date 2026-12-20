/**
 * Pasul 201226 — notificarile push: gruparea, perioada de gratie, textele si tagurile.
 */

import {
  shouldGroup, isDue, pickText, groupTitle, groupPayload, itemPayload, LIST_URL,
  GROUP_THRESHOLD, TRANSLATION_GRACE_MS,
} from '@/lib/pushPlan';

describe('shouldGroup', () => {
  it('grupeaza doar peste prag', () => {
    expect(shouldGroup('marturii', GROUP_THRESHOLD)).toBe(false);
    expect(shouldGroup('marturii', GROUP_THRESHOLD + 1)).toBe(true);
  });

  it('versetul zilei nu se grupeaza niciodata', () => {
    expect(shouldGroup('verse', 50)).toBe(false);
  });
});

describe('isDue', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');

  it('asteapta perioada de gratie, apoi pleaca', () => {
    expect(isDue('2026-12-20T11:55:00Z', now)).toBe(false);
    expect(isDue(new Date(now - TRANSLATION_GRACE_MS).toISOString(), now)).toBe(true);
  });

  it('fara data (verset) sau cu data nevalida pleaca imediat', () => {
    expect(isDue(null, now)).toBe(true);
    expect(isDue(undefined, now)).toBe(true);
    expect(isDue('nu-e-data', now)).toBe(true);
  });
});

describe('pickText', () => {
  const texts = { de: 'Hallo', en: null, ro: 'Salut', ru: null };

  it('limba abonatului, apoi germana, apoi romana', () => {
    expect(pickText(texts, 'de')).toBe('Hallo');
    expect(pickText(texts, 'ru')).toBe('Hallo');
    expect(pickText({ ...texts, de: null }, 'en')).toBe('Salut');
    expect(pickText({ de: null, en: null, ro: null, ru: null }, 'en')).toBe('');
  });
});

describe('groupTitle', () => {
  it('germana si engleza', () => {
    expect(groupTitle('marturii', 10, 'de')).toBe('10 neue Zeugnisse');
    expect(groupTitle('andacht', 5, 'de')).toBe('5 neue Andachten');
    expect(groupTitle('marturii', 10, 'en')).toBe('10 new testimonies');
  });

  it('romana: „de" de la 20 in sus si la sute rotunde', () => {
    expect(groupTitle('marturii', 4, 'ro')).toBe('4 mărturii noi');
    expect(groupTitle('marturii', 19, 'ro')).toBe('19 mărturii noi');
    expect(groupTitle('marturii', 20, 'ro')).toBe('20 de mărturii noi');
    expect(groupTitle('marturii', 101, 'ro')).toBe('101 mărturii noi');
    expect(groupTitle('copii', 25, 'ro')).toBe('25 de conținuturi noi pentru copii');
  });

  it('rusa: forma corecta dupa numeral', () => {
    expect(groupTitle('marturii', 4, 'ru')).toBe('4 новых свидетельства');
    expect(groupTitle('marturii', 10, 'ru')).toBe('10 новых свидетельств');
    expect(groupTitle('marturii', 11, 'ru')).toBe('11 новых свидетельств');
    expect(groupTitle('marturii', 21, 'ru')).toBe('21 новое свидетельство');
    expect(groupTitle('blogs', 22, 'ru')).toBe('22 новые статьи');
  });
});

describe('payload', () => {
  it('fiecare element are tagul lui, ca notificarile sa nu se inlocuiasca intre ele', () => {
    const a = itemPayload('marturii', 'a1', 'Neues Zeugnis', 'Titlu A', '/marturii/a');
    const b = itemPayload('marturii', 'b2', 'Neues Zeugnis', 'Titlu B', '/marturii/b');
    expect(a.tag).not.toBe(b.tag);
    expect(a).toMatchObject({ group: false, renotify: true, url: '/marturii/a' });
  });

  it('grupul duce la lista, are tag fix si nu suna din nou cand inlocuieste un grup', () => {
    const g = groupPayload('marturii', 10, ['A', 'B', ''], 'de');
    expect(g).toMatchObject({
      title: '10 neue Zeugnisse', body: 'A \u00b7 B', url: LIST_URL.marturii, tag: 'radikal-marturii-group', group: true, renotify: false,
    });
  });

  it('corpul grupului e scurtat', () => {
    const g = groupPayload('blogs', 6, Array.from({ length: 6 }, () => 'x'.repeat(60)), 'en');
    expect(g.body.length).toBeLessThanOrEqual(110);
  });
});
