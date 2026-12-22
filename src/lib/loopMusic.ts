// Melodie de fundal care curge fara tresariri: cand se apropie sfarsitul, urmatoarea trecere incepe deja si se amesteca lin cu ea
// (nu se opreste si reporneste brusc). La melodii foarte scurte sau cu durata necunoscuta se foloseste bucla obisnuita a browserului.
//
// Volumul: pe unele telefoane `element.volume` e ignorat de browser (muzica se aude la acelasi nivel oricat ai seta). De aceea volumul
// trece printr-un GainNode (Web Audio), care merge peste tot. Daca sursa nu poate fi citita asa (CORS) sau Web Audio lipseste,
// se foloseste `element.volume`, ca inainte.

const TICK_MS = 50;
const MIN_LEN_FOR_CROSSFADE = 8;

type Gained = HTMLAudioElement & { __gain?: GainNode };

let sharedCtx: AudioContext | null = null;
function audioCtx(): AudioContext | null {
  if (sharedCtx) return sharedCtx;
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    // La revenirea in aplicatie contextul (pus pe pauza de telefon) se reporneste.
    document.addEventListener('visibilitychange', () => {
      if (sharedCtx?.state === 'suspended') void sharedCtx.resume().catch(() => {});
    });
  } catch {
    sharedCtx = null;
  }
  return sharedCtx;
}

let lastEngine: LoopMusic | null = null;

export class LoopMusic {
  private a: Gained | null = null;
  private b: Gained | null = null;
  private cur: Gained | null = null;
  private url = '';
  private vol = 0.15;
  private master = 1;
  private masterTarget = 1;
  private masterRate = 1;
  private timer = 0;
  private useGain = true;
  private xf: { from: Gained; to: Gained; t0: number; dur: number } | null = null;

  constructor() {
    lastEngine = this;
  }

  /** Pentru jurnalul playerului: cum se regleaza volumul si cat e acum. */
  static debug(): string {
    const e = lastEngine;
    if (!e || !e.cur) return 'fara';
    const g = e.cur.__gain;
    return `${g ? 'gain' : 'elem'} v=${(g ? g.gain.value : e.cur.volume).toFixed(2)} ctx=${sharedCtx?.state ?? '-'}`;
  }

  get running(): boolean {
    return Boolean(this.cur && !this.cur.paused);
  }

  private setVol(el: Gained, v: number): void {
    const g = el.__gain;
    if (g) g.gain.value = v;
    else el.volume = v;
  }

  private make(): Gained {
    const el = new Audio() as Gained;
    const ctx = this.useGain ? audioCtx() : null;
    if (ctx) el.crossOrigin = 'anonymous';
    el.src = this.url;
    el.preload = 'auto';
    el.loop = false;
    if (ctx) {
      try {
        const g = ctx.createGain();
        g.gain.value = 0;
        ctx.createMediaElementSource(el).connect(g);
        g.connect(ctx.destination);
        el.__gain = g;
        el.volume = 1;
        // Sursa fara CORS nu poate trece prin Web Audio: revenim la `element.volume`.
        el.addEventListener?.('error', () => this.fallback());
      } catch {
        el.volume = 0;
      }
    } else {
      el.volume = 0;
    }
    return el;
  }

  private fallback(): void {
    if (!this.useGain) return;
    this.useGain = false;
    const was = this.running;
    const url = this.url;
    this.dispose();
    this.url = '';
    this.setSource(url);
    if (was) this.start(0.3);
  }

  /** Alege melodia; daca e alta decat cea de pana acum, se reia de la inceput. */
  setSource(url: string): void {
    if (url === this.url && this.cur) return;
    const wasRunning = this.running;
    this.dispose();
    this.url = url;
    if (!url) return;
    this.a = this.make();
    this.b = this.make();
    this.cur = this.a;
    if (wasRunning) this.start(0.3);
  }

  setVolume(v: number): void {
    this.vol = Math.min(1, Math.max(0, v));
    this.apply();
  }

  /** Porneste (sau reia) melodia, lin daca `fadeSeconds` > 0. */
  start(fadeSeconds: number): void {
    const el = this.cur;
    if (!el) return;
    if (fadeSeconds > 0) {
      if (!this.running) this.master = 0;
      this.masterTarget = 1;
      this.masterRate = 1 / ((fadeSeconds * 1000) / TICK_MS);
    } else {
      this.master = 1;
      this.masterTarget = 1;
    }
    this.apply();
    if (sharedCtx?.state === 'suspended') void sharedCtx.resume().catch(() => {});
    if (el.paused) void el.play().catch(() => {});
    this.ensureTimer();
  }

  /** Se opreste pe loc (pauza); la urmatorul `start` continua de unde a ramas. */
  stop(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.xf = null;
    this.a?.pause();
    this.b?.pause();
    if (this.a) this.setVol(this.a, 0);
    if (this.b) this.setVol(this.b, 0);
  }

  dispose(): void {
    this.stop();
    for (const el of [this.a, this.b]) {
      try {
        el?.__gain?.disconnect();
      } catch {
        /* ignorat */
      }
    }
    this.a = null;
    this.b = null;
    this.cur = null;
  }

  private ensureTimer(): void {
    if (this.timer) return;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  private apply(): void {
    if (!this.cur) return;
    const base = this.vol * this.master;
    if (this.xf) {
      const p = Math.min(1, (Date.now() - this.xf.t0) / this.xf.dur);
      this.setVol(this.xf.from, base * (1 - p));
      this.setVol(this.xf.to, base * p);
    } else {
      this.setVol(this.cur, base);
    }
  }

  private tick(): void {
    const cur = this.cur;
    if (!cur) return;
    if (this.master !== this.masterTarget) {
      this.master = this.master < this.masterTarget ? Math.min(this.masterTarget, this.master + this.masterRate) : Math.max(this.masterTarget, this.master - this.masterRate);
    }
    if (this.xf) {
      if (Date.now() - this.xf.t0 >= this.xf.dur) {
        this.xf.from.pause();
        this.xf.from.currentTime = 0;
        this.setVol(this.xf.from, 0);
        this.cur = this.xf.to;
        this.xf = null;
      }
    } else {
      // Cu ecranul blocat / aplicatia in fundal nu pornim un al doilea element audio (telefonul il poate refuza sau poate
      // incurca sesiunea audio a vocii): bucla nativa, cu o mica cusatura; la revenire, trecerea lina reincepe.
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      cur.loop = hidden;
      if (hidden) {
        this.apply();
        return;
      }
      const d = cur.duration;
      if (Number.isFinite(d) && d >= MIN_LEN_FOR_CROSSFADE) {
        const overlap = Math.min(3, d / 4);
        if (cur.currentTime >= d - overlap && !cur.paused) {
          const next = cur === this.a ? this.b : this.a;
          if (next) {
            next.currentTime = 0;
            this.setVol(next, 0);
            void next.play().catch(() => {});
            this.xf = { from: cur, to: next, t0: Date.now(), dur: Math.max(300, (d - cur.currentTime) * 1000) };
          }
        }
      } else if (cur.ended || (Number.isFinite(d) && d > 0 && cur.currentTime >= d - 0.05)) {
        // Melodie scurta: bucla simpla.
        cur.currentTime = 0;
        void cur.play().catch(() => {});
      }
    }
    this.apply();
  }
}
