// Intinde sau comprima un semnal in timp FARA sa schimbe inaltimea vocii (WSOLA: ferestre suprapuse, aliniate dupa corelatie).
// Folosit pentru a egaliza ritmul intre fragmente: vocea citeste fragmentele scurte mult mai repede decat cele lungi.

const SAMPLE_RATE = 24000;

/** `factor` > 1 = mai lent (mai lung); < 1 = mai rapid. Pentru schimbari mici (pana la ~30%) sunetul ramane natural. */
export function timeStretch(pcm: Int16Array, factor: number, sampleRate = SAMPLE_RATE): Int16Array {
  const N = Math.round(sampleRate * 0.03) & ~1; // fereastra de 30 ms
  if (!Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.005 || pcm.length < N * 3) return pcm;
  const H = N / 2;
  const tol = Math.round(sampleRate * 0.012); // cauta pana la ±12 ms dupa cea mai buna potrivire
  const outLen = Math.round(pcm.length * factor);
  const maxPos = pcm.length - N;

  const x = Float32Array.from(pcm);
  const y = new Float32Array(outLen + N);
  const wsum = new Float32Array(outLen + N);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);

  const put = (src: number, dst: number) => {
    for (let i = 0; i < N; i++) {
      y[dst + i] += win[i] * x[src + i];
      wsum[dst + i] += win[i];
    }
  };

  put(0, 0);
  let prev = 0;
  for (let k = 1; k * H < outLen; k++) {
    const ideal = Math.min(maxPos, Math.max(0, Math.round((k * H) / factor)));
    const natural = prev + H; // continuarea fireasca a fragmentului de dinainte
    let best = ideal;
    if (natural + N <= x.length) {
      const from = Math.max(0, ideal - tol);
      const to = Math.min(maxPos, ideal + tol);
      let bestScore = -Infinity;
      for (let p = from; p <= to; p += 2) {
        let dot = 0;
        let energy = 1e-6;
        for (let i = 0; i < N; i += 4) {
          const v = x[p + i];
          dot += v * x[natural + i];
          energy += v * v;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }
    put(best, k * H);
    prev = best;
  }

  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const v = wsum[i] > 1e-2 ? y[i] / wsum[i] : 0;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v)));
  }
  return out;
}
