'use client';

// „Filtre" pentru voce (admin: Ascultare → Cum se aude vocea): telefon 8 kHz / 8 biti, interfon, radio vechi, sala.
// Se aplica prin Web Audio pe elementul playerului, doar daca ai ales un filtru si piesa intra in „unde se aude".
// Fara filtru ales, elementul nu trece niciodata prin Web Audio (sunetul ramane exact ca inainte).

import { getUiSettingsSync, type VoiceFx, type VoiceFxMode } from '@/lib/uiSettings';
import { fetchCatalog } from '@/lib/audioCatalog';
import { fetchTestimonyMeta } from '@/lib/testimonyCatalog';

interface Rig {
  ctx: AudioContext;
  src: MediaElementAudioSourceNode;
  nodes: AudioNode[];
}
const rigs = new WeakMap<HTMLMediaElement, Rig>();
let engaged = false;

/** Dupa prima folosire a unui filtru elementul ramane legat de Web Audio: toate sursele trebuie cerute cu CORS. */
export const voiceFxEngaged = (): boolean => engaged;

// ---- „unde se aude" -----------------------------------------------------------------------------------------
const seriesOf = new Map<string, Set<string>>();
const chainOf = new Map<string, string[]>();

/** Incarca (o data) seriile si capitolele, ca alegerea „doar la ce aleg eu" sa se poata decide pe loc, fara cereri. */
export function warmVoiceFx(): void {
  const fx = getUiSettingsSync().voiceFx;
  if (!fx || fx.mode === 'off' || fx.scope !== 'selected') return;
  void fetchCatalog()
    .then((c) => {
      for (const g of c.series) for (const t of g.tracks) seriesOf.set(t.slug, new Set([...(seriesOf.get(t.slug) ?? []), g.series.id]));
    })
    .catch(() => {});
  void fetchTestimonyMeta()
    .then((m) => {
      for (const [slug, meta] of Object.entries(m)) chainOf.set(slug, meta.chain);
    })
    .catch(() => {});
}

export function inFxScope(fx: VoiceFx, t: { slug: string; table?: string }): boolean {
  if (fx.scope === 'all') return true;
  if (t.table === 'testimonies' || t.slug.startsWith('m-')) {
    if (fx.testimonies) return true;
    return (chainOf.get(t.slug) ?? []).some((id) => fx.sectionIds.includes(id));
  }
  const inSeries = [...(seriesOf.get(t.slug) ?? [])].some((id) => fx.seriesIds.includes(id));
  return inSeries || fx.blogs;
}

/** Filtrul de aplicat acestei piese (`off` daca nu e ales sau piesa nu intra in „unde se aude"). */
export function voiceFxFor(t: { slug: string; table?: string }): VoiceFxMode {
  const fx = getUiSettingsSync().voiceFx;
  if (!fx || fx.mode === 'off') return 'off';
  return inFxScope(fx, t) ? fx.mode : 'off';
}

// ---- lanturile audio ----------------------------------------------------------------------------------------
interface Chain {
  input: AudioNode;
  output: AudioNode;
  nodes: AudioNode[];
}

function biquad(ctx: AudioContext, type: BiquadFilterType, frequency: number, q = 0.707, gain = 0): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.gain.value = gain;
  return f;
}

function shaper(ctx: AudioContext, curve: Float32Array): WaveShaperNode {
  const s = ctx.createWaveShaper();
  s.curve = curve as Float32Array<ArrayBuffer>;
  s.oversample = 'none';
  return s;
}

/** Sunet „in trepte" de 8 biti (256 de niveluri). */
function bitCrushCurve(bits = 8): Float32Array {
  const n = 4097;
  const levels = 2 ** (bits - 1) - 0.5;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.round(x * levels) / levels;
  }
  return c;
}

/** Saturatie lina (tanh): cu cat `drive` e mai mare, cu atat sunetul e mai „taiat". */
function softClipCurve(drive: number): Float32Array {
  const n = 2048;
  const c = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i += 1) c[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * drive) / norm;
  return c;
}

function gainNode(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function series(nodes: AudioNode[]): Chain {
  for (let i = 0; i < nodes.length - 1; i += 1) nodes[i].connect(nodes[i + 1]);
  return { input: nodes[0], output: nodes[nodes.length - 1], nodes };
}

/** Ecou de sala: zgomot care se stinge exponential, ~2,4 s. */
function hallImpulse(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2.4);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
  }
  return buf;
}

function build(ctx: AudioContext, mode: VoiceFxMode): Chain | null {
  switch (mode) {
    case 'phone':
      // Banda telefonica (2 x trece-sus / trece-jos, panta abrupta) + 8 biti + usoara crestere a nivelului.
      return series([biquad(ctx, 'highpass', 300), biquad(ctx, 'highpass', 300), biquad(ctx, 'lowpass', 3400), biquad(ctx, 'lowpass', 3400), shaper(ctx, bitCrushCurve(8)), gainNode(ctx, 1.25)]);
    case 'intercom':
      return series([biquad(ctx, 'highpass', 700), biquad(ctx, 'lowpass', 2400), biquad(ctx, 'peaking', 1600, 1.2, 9), shaper(ctx, softClipCurve(5)), gainNode(ctx, 0.7)]);
    case 'radio':
      return series([biquad(ctx, 'highpass', 220), biquad(ctx, 'lowpass', 4800), biquad(ctx, 'peaking', 1200, 0.9, 4), shaper(ctx, softClipCurve(1.6)), gainNode(ctx, 0.95)]);
    case 'hall': {
      const input = gainNode(ctx, 1);
      const output = gainNode(ctx, 1);
      const conv = ctx.createConvolver();
      conv.buffer = hallImpulse(ctx);
      const wet = gainNode(ctx, 0.32);
      input.connect(output);
      input.connect(conv);
      conv.connect(wet);
      wet.connect(output);
      return { input, output, nodes: [input, conv, wet, output] };
    }
    default:
      return null;
  }
}

/** Starea pentru jurnalul playerului (de ex. „phone/running"). */
export function voiceFxState(el: HTMLMediaElement): string {
  const rig = rigs.get(el);
  return rig ? rig.ctx.state : 'neatins';
}

/** Leaga elementul de filtrul ales (sau, fara filtru, il lasa direct la iesire, daca era deja legat). */
export function applyVoiceFx(el: HTMLMediaElement, mode: VoiceFxMode): void {
  if (typeof window === 'undefined') return;
  let rig = rigs.get(el);
  if (!rig) {
    if (mode === 'off') return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      rig = { ctx, src: ctx.createMediaElementSource(el), nodes: [] };
      rigs.set(el, rig);
      engaged = true;
      // Cu ecranul blocat telefonul poate pune contextul pe pauza: il repornim la revenire si la fiecare piesa noua.
      document.addEventListener('visibilitychange', () => {
        if (rig && rig.ctx.state === 'suspended') void rig.ctx.resume().catch(() => {});
      });
    } catch {
      return;
    }
  }
  try {
    rig.src.disconnect();
    rig.nodes.forEach((n) => n.disconnect());
    const chain = build(rig.ctx, mode);
    if (!chain) {
      rig.nodes = [];
      rig.src.connect(rig.ctx.destination);
    } else {
      rig.nodes = chain.nodes;
      rig.src.connect(chain.input);
      chain.output.connect(rig.ctx.destination);
    }
    if (rig.ctx.state === 'suspended') void rig.ctx.resume().catch(() => {});
  } catch {
    /* ignorat */
  }
}
