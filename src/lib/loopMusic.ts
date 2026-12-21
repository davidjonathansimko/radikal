// Melodie de fundal care curge fara tresariri: cand se apropie sfarsitul, urmatoarea trecere incepe deja si se amesteca lin cu ea
// (nu se opreste si reporneste brusc). La melodii foarte scurte sau cu durata necunoscuta se foloseste bucla obisnuita a browserului.

const TICK_MS = 50;
const MIN_LEN_FOR_CROSSFADE = 8;

export class LoopMusic {
  private a: HTMLAudioElement | null = null;
  private b: HTMLAudioElement | null = null;
  private cur: HTMLAudioElement | null = null;
  private url = '';
  private vol = 0.15;
  private master = 1;
  private masterTarget = 1;
  private masterRate = 1;
  private timer = 0;
  private xf: { from: HTMLAudioElement; to: HTMLAudioElement; t0: number; dur: number } | null = null;

  get running(): boolean {
    return Boolean(this.cur && !this.cur.paused);
  }

  private make(): HTMLAudioElement {
    const el = new Audio(this.url);
    el.preload = 'auto';
    el.loop = false;
    el.volume = 0;
    return el;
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
    if (this.a) this.a.volume = 0;
    if (this.b) this.b.volume = 0;
  }

  dispose(): void {
    this.stop();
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
      this.xf.from.volume = base * (1 - p);
      this.xf.to.volume = base * p;
    } else {
      this.cur.volume = base;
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
        this.xf.from.volume = 0;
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
            next.volume = 0;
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
