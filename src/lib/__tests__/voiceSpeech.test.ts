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

  it('liniuta scurta nu sparge fragmentul; fiecare virgula il taie, cu pauza reala', () => {
    expect(splitUnits('Acesta este - acela fiind altul').units.length).toBe(1);
    const list = splitUnits('Primul lucru, al doilea lucru, al treilea lucru.').units;
    expect(list.map((u) => u.text)).toEqual(['Primul lucru,', 'al doilea lucru,', 'al treilea lucru.']);
    expect(list[0].pauseMs).toBeGreaterThanOrEqual(320);
    expect(list[2].pauseMs).toBeGreaterThan(list[0].pauseMs);
    const long = splitUnits('Acesta este un text destul de lung, scris ca sa se vada - acela fiind altul si inca ceva dupa el.');
    expect(long.units.length).toBe(2);
    expect(long.units[0].pauseMs).toBeGreaterThan(120);
  });

  it('virgula, „:” si „;” taie mereu, cu pauza reala; numerele de verset („1,2”) nu sunt virgula de propozitie', () => {
    const title = splitUnits('„Ob sie jetzt auf mich hören oder nicht“: wenn die Botschaft nicht ankommt... [pauză 0,3s]');
    expect(title.units.length).toBe(2);
    expect(title.units[0].pauseMs).toBeGreaterThanOrEqual(460);
    const incidental = splitUnits('Zunächst einmal spiegelt dieser Ausdruck das, übrigens berechtigte, Staunen eines jeden Menschen wider, der der Herrlichkeit Gottes begegnet.');
    expect(incidental.units.length).toBe(4);
    expect(incidental.units.slice(0, 3).every((u) => u.text.endsWith(','))).toBe(true);
    expect(splitUnits('Er dachte, dass nichts geschehen sei.').units.length).toBe(2);
    expect(splitUnits('Das war gut, ja.').units.length).toBe(2);
    // „1,2” (capitol si verset) nu e virgula de propozitie
    expect(splitUnits('Judas 1,2 steht dort.').units.length).toBe(1);
  });

  it('ghilimelele germane de inchidere nu strica sfarsitul propozitiei (fara virgula adaugata, cu pauza de punct)', () => {
    const a = splitUnits('Er sagte: „Bereitet euch auf die Beerdigung vor!“ [pauză 0,2s] Es gab jedoch etwas anderes.').units;
    const quoted = a.find((u) => u.text.endsWith('vor!“'));
    expect(quoted).toBeDefined();
    expect(quoted?.openEnd).toBeFalsy();
    expect(unitSpeechInput(quoted!)).toBe('„Bereitet euch auf die Beerdigung vor!“');
    expect(quoted!.pauseMs).toBeGreaterThanOrEqual(760 + 200);
    const b = splitUnits('„Nein! Der Mensch hat noch so und so lange zu leben.“ [pauză 0,2s] Er erhielt Zahlen.').units;
    const last = b.find((u) => u.text.endsWith('leben.“'));
    expect(last?.openEnd).toBeFalsy();
    expect(last!.pauseMs).toBeGreaterThanOrEqual(700 + 200);
  });

  it('abrevierile si numerele ordinale nu inchid propozitia', () => {
    expect(splitUnits('Das ist z. B. die Heilung von Kranken.').units.length).toBe(1);
    expect(splitUnits('Dr. Müller kam am 3. Juni nach Hause.').units.length).toBe(1);
    expect(splitUnits('Siehe Joh. 3,16 und bzw. Röm. 8,1 dazu.').units.length).toBe(1);
    expect(splitUnits('Er kam. Dann ging er.').units.length).toBe(2);
    expect(splitUnits('Er kam nach Hause usw. und ging wieder.').units.length).toBe(1);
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
