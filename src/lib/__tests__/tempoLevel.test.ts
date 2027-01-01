import { levelTempo, syllablesOf, trimClip, clipFromPcm, splitUnits, splitOriginal, pausesIn, capPauses, countCommaPauses, withCommaPauses, splitClauses, type Unit } from '@/lib/audioTimings';
import { timeStretch } from '@/lib/timeStretch';

const RATE = 24000;

// Semnal „voce": sunet periodic (150 Hz cu armonici), ca sa se poata masura durata si inaltimea.
function voice(seconds: number, f0 = 150): Int16Array {
  const out = new Int16Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] = Math.round(6000 * Math.sin(2 * Math.PI * f0 * t) + 2500 * Math.sin(4 * Math.PI * f0 * t) + 1200 * Math.sin(6 * Math.PI * f0 * t));
  }
  return out;
}

function zeroCrossings(pcm: Int16Array): number {
  let n = 0;
  for (let i = 1; i < pcm.length; i++) if (pcm[i - 1] < 0 !== pcm[i] < 0) n++;
  return n;
}

describe('timeStretch', () => {
  it('schimba durata, nu inaltimea vocii', () => {
    const src = voice(1);
    for (const factor of [0.85, 1.2, 1.3]) {
      const out = timeStretch(src, factor);
      expect(Math.abs(out.length / src.length - factor)).toBeLessThan(0.01);
      const hz = (zeroCrossings(out) / 2) / (out.length / RATE);
      expect(Math.abs(hz - 150)).toBeLessThan(6);
    }
  });

  it('factor ~1 sau clip foarte scurt: nu se atinge', () => {
    const src = voice(1);
    expect(timeStretch(src, 1.001)).toBe(src);
    const tiny = voice(0.01);
    expect(timeStretch(tiny, 1.3)).toBe(tiny);
  });

  it('nu depaseste intervalul int16', () => {
    const loud = new Int16Array(RATE).map((_, i) => (i % 40 < 20 ? 32767 : -32768));
    const out = timeStretch(loud, 1.25);
    expect(out.every((v) => v >= -32768 && v <= 32767)).toBe(true);
  });
});

describe('levelTempo: fragmentele prea repezi se incetinesc, cele lente nu se grabesc niciodata', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'Haus');
  const unit = (n: number): Unit => ({ text: words(n).join(' '), first: 0, words: words(n), pauseMs: 300 });

  it('numara silabele (numerele se rostesc lung: 53 = dreiundfünfzig)', () => {
    expect(syllablesOf(['Die', 'Haus', '—', '12'])).toBe(1 + 1 + 1);
    expect(syllablesOf(['Kapitel', '53,', 'Vers', '5'])).toBe(3 + 4 + 1 + 1);
    expect(syllablesOf(['Jesaja'])).toBe(3);
  });

  it('un fragment citit prea repede e incetinit, cele normale raman la fel', () => {
    // 3 fragmente normale de 8 silabe in 1.6 s (5 silabe/s) si unul de 8 silabe in 1.0 s (8 silabe/s)
    const units = [unit(8), unit(8), unit(8), unit(8)];
    const clips = [1.6, 1.6, 1.6, 1.0].map((s) => clipFromPcm(voice(s)));
    const out = levelTempo(units, clips);
    expect(out[0]).toBe(clips[0]);
    expect(out[2]).toBe(clips[2]);
    expect(out[3].pcm.length / RATE).toBeGreaterThan(1.2);
    expect(out[3].pcm.length / RATE).toBeLessThanOrEqual(1.0 * 1.3 + 0.01);
  });

  it('un fragment lent (solemn) NU se grabeste', () => {
    const units = [unit(8), unit(8), unit(8), unit(8)];
    const clips = [1.6, 1.6, 1.6, 2.4].map((s) => clipFromPcm(voice(s)));
    const out = levelTempo(units, clips);
    expect(out[3]).toBe(clips[3]);
  });

  it('fara destule fragmente de comparat (text scurt) nu schimba ritmul', () => {
    const units = [unit(8), unit(8)];
    const clips = [1.6, 1.0].map((s) => clipFromPcm(voice(s)));
    const out = levelTempo(units, clips);
    expect(out[0]).toBe(clips[0]);
    expect(out[1]).toBe(clips[1]);
  });

  it('fragmentele de 1-3 silabe (ex. „Doch,”) nu se ating', () => {
    const units = [unit(8), unit(8), unit(8), unit(2)];
    const clips = [1.6, 1.6, 1.6, 0.2].map((s) => clipFromPcm(voice(s)));
    expect(levelTempo(units, clips)[3]).toBe(clips[3]);
  });

  it('trimClip + splitUnits raman compatibile (pauzele vin din unitati, nu din clip)', () => {
    const { units } = splitUnits('Erster Satz hier, zweiter Satz dort.');
    expect(units.map((u) => u.pauseMs)).toEqual([320, 1150]);
    expect(trimClip(voice(0.5)).pcm.length).toBeGreaterThan(0);
  });
});

describe('pauze in interiorul unei propozitii', () => {
  const silence = (s: number) => new Int16Array(Math.round(s * RATE));
  const sentence = (gapS: number) => {
    const a = voice(0.6);
    const b = silence(gapS);
    const c = voice(0.6);
    const pcm = new Int16Array(a.length + b.length + c.length);
    pcm.set(a, 0);
    pcm.set(b, a.length);
    pcm.set(c, a.length + b.length);
    return clipFromPcm(pcm);
  };

  it('pausesIn numara pauzele de cel putin 260 ms', () => {
    expect(pausesIn(sentence(0.4))).toBe(1);
    expect(pausesIn(sentence(0.1))).toBe(0);
    expect(pausesIn(clipFromPcm(voice(1)))).toBe(0);
  });

  it('capPauses scurteaza pauza lunga la maximul cerut si pastreaza vorbirea', () => {
    const long = sentence(0.55);
    const out = capPauses(long, 340);
    expect(Math.abs((out.pcm.length - long.pcm.length) / RATE + 0.21)).toBeLessThan(0.03);
    expect(pausesIn(out, 300)).toBe(1);
    expect(pausesIn(out, 400)).toBe(0);
    const short = sentence(0.3);
    expect(capPauses(short, 340)).toBe(short);
  });

  it('virgulele se transforma in cereri de pauza; cifrele din „1,2” nu', () => {
    expect(countCommaPauses('Er kam, sah, siegte.')).toBe(2);
    expect(withCommaPauses('Er kam, sah: „ja“, gut.')).toBe('Er kam, [pause short] sah: [pause short] „ja“, [pause short] gut.');
    expect(countCommaPauses('Judas 1,2 steht dort.')).toBe(0);
    expect(countCommaPauses('Er kam,')).toBe(0);
  });

  it('splitClauses taie dupa virgula si pastreaza semnul', () => {
    expect(splitClauses('Er kam, sah und siegte, ging.')).toEqual(['Er kam,', 'sah und siegte,', 'ging.']);
  });

  it('cu pauze explicite (Chirp) propozitia ramane intreaga; fara ele, virgula o taie', () => {
    const text = 'Die Christen müssen glauben, dass derselbe Gott, der vergibt, auch heilen kann.';
    expect(splitUnits(text, { clauses: false }).units).toHaveLength(1);
    expect(splitUnits(text).units.length).toBeGreaterThan(3);
    const two = splitUnits('Erster Satz, mit Komma. Zweiter Satz.', { clauses: false }).units;
    expect(two.map((u) => u.text)).toEqual(['Erster Satz, mit Komma.', 'Zweiter Satz.']);
  });

  it('modul original: se taie doar la pauzele scrise de tine; virgulele si punctele raman in text', () => {
    const text = 'Erster Satz, mit Komma. Zweiter Satz. [pauză 0,5s] Dritter Satz!\n\nNeuer Absatz hier.';
    const { units, words } = splitOriginal(text);
    expect(units).toHaveLength(2);
    expect(units[0].text).toBe('Erster Satz, mit Komma. Zweiter Satz.');
    expect(units[0].pauseMs).toBe(500);
    expect(units[1].text).toBe('Dritter Satz!\n\nNeuer Absatz hier.');
    expect(words).toHaveLength(11);
    expect(units[1].first).toBe(6);
  });

  it('modul original: un text foarte lung se taie doar la sfarsit de propozitie', () => {
    const sentence = 'Das ist ein ziemlich langer Satz mit vielen Wörtern darin. ';
    const { units } = splitOriginal(sentence.repeat(40), 500);
    expect(units.length).toBeGreaterThan(2);
    expect(units.every((u) => u.text.endsWith('.'))).toBe(true);
  });
});

