import { speechText, stripPauseMarkers } from '@/lib/speechText';
import { splitUnits } from '@/lib/audioTimings';
import { applyGlossary, countPauseMarks, insertAt, replaceWord, scriptFromContent, withoutPauseMarks } from '@/lib/voiceScript';

describe('speechText: liniutele nu se mai citesc „minus"', () => {
  it('o liniuta intre cuvinte devine pauza (virgula)', () => {
    expect(speechText('Dieser ist - der andere', 'de')).toBe('Dieser ist, der andere');
    expect(speechText('Acesta este – acela', 'ro')).toBe('Acesta este, acela');
  });

  it('liniuta dupa punctuatie nu dubleaza semnele', () => {
    expect(speechText('Ja, - nein', 'de')).toBe('Ja, nein');
  });

  it('liniuta de lista de la inceputul randului dispare', () => {
    expect(speechText('- Primul punct\n- Al doilea', 'ro')).toBe('Primul punct\nAl doilea');
  });

  it('cratima dintre litere si intervalele de numere merg ca inainte', () => {
    expect(speechText('Moșu-Elisei', 'ro')).toBe('Moșu-Elisei');
    expect(speechText('versetele 1 - 3', 'ro')).toBe('versetele 1 la 3');
    expect(speechText('2020-11-01', 'de')).toBe('2020-11-01');
  });
});

describe('pauze', () => {
  it('splitUnits: o pauza ceruta se adauga dupa propozitia dinainte, iar marcajul nu e cuvant', () => {
    const plain = splitUnits('Das ist der erste Satz. Das ist der zweite Satz.');
    const marked = splitUnits('Das ist der erste Satz. [pauză lungă] Das ist der zweite Satz.');
    expect(marked.words).toEqual(plain.words);
    expect(marked.units[0].pauseMs - plain.units[0].pauseMs).toBe(1400);
    expect(marked.units[1].pauseMs).toBe(plain.units[1].pauseMs);
    const short = splitUnits('Erster Satz hier. [pauză] Zweiter Satz hier.');
    expect(short.units[0].pauseMs - splitUnits('Erster Satz hier. Zweiter Satz hier.').units[0].pauseMs).toBe(700);
  });

  it('rand gol = paragraf nou = pauza mai lunga decat la sfarsit de propozitie', () => {
    const { units } = splitUnits('Primul paragraf aici.\n\nAl doilea paragraf aici.');
    const inside = splitUnits('Primul paragraf aici. Al doilea paragraf aici.').units[0].pauseMs;
    expect(units[0].pauseMs).toBeGreaterThan(inside);
  });

  it('liniuta singura intre cuvinte taie propozitia si pune o mica pauza', () => {
    const { units } = splitUnits('Acesta este - acela fiind altul');
    expect(units.length).toBe(2);
    expect(units[0].pauseMs).toBeGreaterThan(120);
  });

  it('marcajele se scot din textul trimis ca o singura cerere', () => {
    expect(stripPauseMarkers('Hallo [pauză] Welt [pauză lungă] Ende').replace(/\s+/g, ' ')).toBe('Hallo Welt Ende');
  });
});

describe('textul pentru voce', () => {
  it('pastreaza paragrafele si scoate HTML', () => {
    expect(scriptFromContent('<p>Unu</p><p>Doi &amp; trei</p>')).toBe('Unu\n\nDoi & trei');
  });

  it('inlocuieste doar cuvinte intregi si pastreaza litera mare', () => {
    expect(replaceWord('Stefan a venit. stefan pleaca. Stefanescu ramane.', 'stefan', 'stephen')).toEqual({
      text: 'Stephen a venit. stephen pleaca. Stefanescu ramane.',
      count: 2,
    });
    // Cum scrii tu inlocuirea, asa ramane (nume propriu cu litera mare).
    expect(replaceWord('Ștefan a venit. ștefan pleacă.', 'Ștefan', 'Stephen').text).toBe('Stephen a venit. Stephen pleacă.');
    expect(replaceWord('nimic aici', 'Stefan', 'Stephen').count).toBe(0);
  });

  it('regulile ținute minte se aplica toate', () => {
    expect(applyGlossary('Ștefan și Ioan', [{ from: 'Ștefan', to: 'Stephen' }, { from: 'Ioan', to: 'John' }])).toEqual({ text: 'Stephen și John', count: 2 });
  });

  it('numara pauzele puse si le scoate pentru DeepL', () => {
    expect(countPauseMarks('a [pauză] b [pauză lungă] c')).toBe(2);
    expect(withoutPauseMarks('a [pauză] b')).toBe('a b');
  });

  it('insereaza marcajul la cursor, fara sa lipeasca cuvintele', () => {
    expect(insertAt('abc def', 3, '[pauză]')).toEqual({ text: 'abc [pauză] def', caret: 11 });
    expect(insertAt('abc', 3, '[pauză]').text).toBe('abc [pauză]');
  });
});
