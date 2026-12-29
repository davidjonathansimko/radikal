import { speechText, stripPauseMarkers, pauseTag } from '@/lib/speechText';
import { splitUnits, unitSpeechInput } from '@/lib/audioTimings';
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

  it('bucatile sunt lungi: la virgula nu se taie propozitiile scurte, iar liniuta scurta nu o sparge (vocea face singura pauza)', () => {
    expect(splitUnits('Acesta este - acela fiind altul').units.length).toBe(1);
    expect(splitUnits('Primul lucru, al doilea lucru, al treilea lucru.').units.length).toBe(1);
    const long = splitUnits('Acesta este un text destul de lung, scris ca sa se vada - acela fiind altul si inca ceva dupa el.');
    expect(long.units.length).toBe(2);
    expect(long.units[0].pauseMs).toBeGreaterThan(120);
  });

  it('virgula dupa o propozitie mai lunga si „:” dupa un titlu scurt au pauze reale (nu ramân pe seama vocii)', () => {
    const title = splitUnits('„Ob sie jetzt auf mich hören oder nicht“: wenn die Botschaft nicht ankommt... [pauză 0,3s]');
    expect(title.units.length).toBe(2);
    expect(title.units[0].pauseMs).toBeGreaterThanOrEqual(420);
    const s = splitUnits('Diese Botschaft war ein strenges Urteil des Herrn über diese Familie, da sie nicht auf dem geistlichen Niveau geblieben war, das Gott vorgesehen hatte.');
    expect(s.units.length).toBe(3);
    expect(unitSpeechInput(s.units[0]).endsWith(',')).toBe(true);
    expect(s.units[0].pauseMs).toBeGreaterThanOrEqual(280);
    expect(splitUnits('Er dachte, dass nichts geschehen sei.').units.length).toBe(1);
  });

  it('o pauza pusa in mijlocul propozitiei: bucata se citeste cu virgula la capat, ca sa nu sune a sfarsit', () => {
    const a = splitUnits('Fratele meu a venit [pauză] la noi acasa.').units;
    expect(a[0].openEnd).toBe(true);
    expect(unitSpeechInput(a[0])).toBe('Fratele meu a venit,');
    const b = splitUnits('Fratele meu a venit. [pauză] La noi acasa.').units;
    expect(b[0].openEnd).toBeFalsy();
    expect(unitSpeechInput(b[0])).toBe('Fratele meu a venit.');
  });

  it('pauza cu durata aleasa de tine: [pauză 2,5s] = 2500 ms, intre 0,2 si 10 s', () => {
    const base = splitUnits('Erster Satz hier. Zweiter Satz hier.').units[0].pauseMs;
    const at = (tag: string) => splitUnits(`Erster Satz hier. ${tag} Zweiter Satz hier.`);
    expect(at('[pauză 2,5s]').units[0].pauseMs - base).toBe(2500);
    expect(at('[pauză 3 s]').units[0].pauseMs - base).toBe(3000);
    expect(at('[pauză 99s]').units[0].pauseMs - base).toBe(10000);
    expect(at('[pauză 0s]').units[0].pauseMs - base).toBe(200);
    expect(at('[pauză 2s]').words).toEqual(splitUnits('Erster Satz hier. Zweiter Satz hier.').words);
    expect(pauseTag(1.5)).toBe('[pauză 1,5s]');
    expect(countPauseMarks(`a ${pauseTag(2)} b`)).toBe(1);
    expect(stripPauseMarkers('Hallo [pauză 2s] Welt').replace(/\s+/g, ' ')).toBe('Hallo Welt');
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
