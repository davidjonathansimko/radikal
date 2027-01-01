import { levelTempo, syllablesOf, trimClip, clipFromPcm, splitUnits, type Unit } from '@/lib/audioTimings';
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

describe('levelTempo: fragmentele repezi se aduc la ritmul textului', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'Haus');
  const unit = (n: number): Unit => ({ text: words(n).join(' '), first: 0, words: words(n), pauseMs: 300 });

  it('numara silabele', () => {
    expect(syllablesOf(['Die', 'Haus', '—', '12'])).toBe(1 + 1 + 2);
  });

  it('un fragment scurt citit prea repede e incetinit, cele normale raman la fel', () => {
    // 3 fragmente normale de 8 silabe in 1.6 s (5 silabe/s) si unul de 8 silabe in 1.0 s (8 silabe/s)
    const units = [unit(8), unit(8), unit(8), unit(8)];
    const clips = [1.6, 1.6, 1.6, 1.0].map((s) => clipFromPcm(voice(s)));
    const out = levelTempo(units, clips);
    expect(out[0]).toBe(clips[0]);
    expect(out[2]).toBe(clips[2]);
    expect(out[3].pcm.length / RATE).toBeGreaterThan(1.2);
    expect(out[3].pcm.length / RATE).toBeLessThanOrEqual(1.0 * 1.3 + 0.01);
  });

  it('fara destule fragmente de comparat (text scurt) nu schimba nimic', () => {
    const units = [unit(8), unit(8)];
    const clips = [1.6, 1.0].map((s) => clipFromPcm(voice(s)));
    expect(levelTempo(units, clips)).toBe(clips);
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
