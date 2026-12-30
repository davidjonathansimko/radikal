import { hub, listWindow, getNav, type HubTrack } from '@/lib/audioHub';

jest.mock('@/lib/uiSettings', () => ({
  getUiSettingsSync: () => ({ offlineAudio: false, miniPlayerSheet: 'modern', miniPlayer: 'bar', resumePos: true, queue: true, lockedGap: (globalThis as { __lockedGap?: boolean }).__lockedGap === true }),
}));
jest.mock('@/lib/listenGate', () => ({ canListen: () => true, blockedListen: jest.fn() }));
jest.mock('@/lib/mediaArtwork', () => ({ wideArtwork: jest.fn(), ARTWORK_SIZE: '512x512' }));
jest.mock('@/lib/blogSpeech', () => ({ loadSpeechText: jest.fn(), buildSpeechUrl: jest.fn() }));
jest.mock('@/lib/audioCatalog', () => ({ fetchCatalog: jest.fn().mockResolvedValue({ all: [], recommended: [], series: [] }) }));

class FakeAudio {
  static last: FakeAudio | null = null;
  currentTime = 0;
  duration = 100;
  paused = true;
  ended = false;
  volume = 1;
  preload = '';
  private _src = '';
  private handlers: Record<string, (() => void)[]> = {};
  constructor() {
    FakeAudio.last = this;
  }
  get src() {
    return this._src;
  }
  set src(v: string) {
    this._src = v;
    this.currentTime = 0;
    this.ended = false;
  }
  load() {}
  addEventListener(name: string, fn: () => void) {
    (this.handlers[name] ||= []).push(fn);
  }
  removeEventListener(name: string, fn: () => void) {
    this.handlers[name] = (this.handlers[name] || []).filter((f) => f !== fn);
  }
  play() {
    this.paused = false;
    (this.handlers.play || []).forEach((f) => f());
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    (this.handlers.pause || []).forEach((f) => f());
  }
  finish() {
    this.currentTime = this.duration;
    this.ended = true;
    this.paused = true;
    (this.handlers.ended || []).forEach((f) => f());
  }
  tick() {
    (this.handlers.timeupdate || []).forEach((f) => f());
  }
}

const mediaPlay = jest.fn().mockResolvedValue(undefined);

const track = (n: number): HubTrack => ({ slug: `m-t${n}`, lang: 'de', title: `T${n}`, href: `/marturii/m/t${n}` });
const four = [1, 2, 3, 4].map(track);
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(() => {
  (global as unknown as { Audio: unknown }).Audio = FakeAudio;
  (global as unknown as { fetch: unknown }).fetch = jest.fn().mockResolvedValue({ json: () => Promise.resolve({ audioUrl: 'http://x/a.mp3' }) });
  // „Ancora” de sesiune foloseste un element audio real (jsdom nu stie sa-l porneasca).
  window.HTMLMediaElement.prototype.play = mediaPlay;
  window.HTMLMediaElement.prototype.pause = jest.fn();
});

beforeEach(() => {
  localStorage.clear();
  hub.stop();
});

afterAll(() => hub.stop());

const idx = () => hub.getState().listIndex;
const win = () => listWindow(hub.getState()).map((w) => w.index + 1);

describe('Hörliste: lista activa, next / previous, fereastra de 3', () => {
  it('fereastra urmeaza directia: inainte piesa curenta e prima, inapoi e ultima, la capete se opreste', async () => {
    await hub.playFrom('c', four, 0);
    expect(win()).toEqual([1, 2, 3]);
    await hub.next();
    expect(idx()).toBe(1);
    expect(win()).toEqual([2, 3, 4]);
    await hub.next();
    await hub.next();
    expect(idx()).toBe(3);
    expect(win()).toEqual([2, 3, 4]);
    expect(getNav(hub.getState()).hasNext).toBe(false);
    await hub.prev();
    expect(idx()).toBe(2);
    expect(win()).toEqual([1, 2, 3]);
    await hub.next();
    expect(win()).toEqual([2, 3, 4]);
    // Lista ramane intreaga: nimic nu se scoate cand e ascultat.
    expect(hub.getState().list).toHaveLength(4);
  });

  it('la prima piesa nu exista „anterior"; un articol singur nu are nici anterior, nici urmator', async () => {
    await hub.playFrom('c', four, 0);
    expect(getNav(hub.getState())).toEqual({ hasNext: true, hasPrev: false });
    await hub.playBlog(track(9));
    expect(hub.getState().listId).toBe('single');
    expect(getNav(hub.getState())).toEqual({ hasNext: false, hasPrev: false });
  });

  it('doar piesa curenta isi tine locul: cea lasata in urma reincepe de la inceput', async () => {
    await hub.playFrom('c', four, 0);
    FakeAudio.last!.currentTime = 34;
    await hub.next();
    expect(localStorage.getItem('radikalAudioPos:m-t1:de')).toBeNull();
    expect(FakeAudio.last!.currentTime).toBe(0);
  });

  it('dupa ultima piesa: ramane playerul, „ended"; Play = Replay de la inceput; Next e dezactivat', async () => {
    jest.useFakeTimers();
    await hub.playFrom('c', four, 3);
    const a = FakeAudio.last!;
    a.finish();
    expect(hub.getState().ended).toBe(true);
    expect(hub.getState().track?.slug).toBe('m-t4');
    expect(getNav(hub.getState()).hasNext).toBe(false);
    hub.toggle();
    expect(hub.getState().ended).toBe(false);
    expect(a.currentTime).toBe(0);
    expect(a.paused).toBe(false);
    jest.useRealTimers();
  });

  it('piesa urmatoare porneste pe loc, fara asteptare de retea: adresa e rezolvata dinainte (merge si cu ecranul blocat)', async () => {
    await hub.playFrom('c', four, 0);
    await flush();
    await flush();
    const a = FakeAudio.last!;
    a.finish();
    a.finish();
    // Fara niciun `await`: elementul canta deja urmatoarea piesa.
    expect(a.src).toBe('http://x/a.mp3');
    expect(a.paused).toBe(false);
    expect(idx()).toBe(1);
  });

  it('intre doua piese din lista sunt 2 secunde de liniste (pe acelasi element), apoi porneste urmatoarea', async () => {
    await hub.playFrom('c', four, 0);
    const a = FakeAudio.last!;
    a.finish();
    expect(hub.getState().gap).toBe(true);
    expect(idx()).toBe(0);
    expect(a.src).toContain('data:audio/wav');
    // Se termina liniștea: urmatoarea piesa porneste pe acelasi element audio.
    a.finish();
    await flush();
    await flush();
    expect(idx()).toBe(1);
    expect(hub.getState().gap).toBe(false);
    expect(FakeAudio.last).toBe(a);
    expect(a.src).toBe('http://x/a.mp3');
  });

  it('cu ecranul blocat nu mai e pauza de liniste: sursa se schimba o singura data, direct pe urmatoarea piesa', async () => {
    await hub.playFrom('c', four, 0);
    await flush();
    await flush();
    const a = FakeAudio.last!;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      a.finish();
      expect(hub.getState().gap).toBe(false);
      expect(a.src).toBe('http://x/a.mp3');
      expect(a.paused).toBe(false);
      expect(idx()).toBe(1);
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    }
  });

  it('cu ecranul blocat piesa urmatoare porneste cu ~0,3 s inainte de final, fara „ended”; o a doua pista de liniste tine sesiunea vie', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      await hub.playFrom('c', four, 0);
      await flush();
      await flush();
      const a = FakeAudio.last!;
      const anchors = mediaPlay.mock.instances as HTMLAudioElement[];
      expect(anchors.some((e) => e.loop)).toBe(true);
      a.currentTime = 90;
      a.tick();
      expect(idx()).toBe(0);
      a.currentTime = 99.8;
      a.tick();
      expect(idx()).toBe(1);
      expect(a.ended).toBe(false);
      expect(a.paused).toBe(false);
      expect(a.src).toBe('http://x/a.mp3');
    } finally {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    }
  });

  it('cu optiunea „pauza si cu ecranul blocat” (admin), piesele au cele 2 secunde de liniste si cu ecranul blocat', async () => {
    (globalThis as { __lockedGap?: boolean }).__lockedGap = true;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      await hub.playFrom('c', four, 0);
      await flush();
      await flush();
      const a = FakeAudio.last!;
      a.currentTime = 99.8;
      a.tick();
      expect(hub.getState().gap).toBe(true);
      expect(idx()).toBe(0);
      expect(a.src).toContain('data:audio/wav');
      a.finish();
      await flush();
      await flush();
      expect(idx()).toBe(1);
      expect(hub.getState().gap).toBe(false);
    } finally {
      (globalThis as { __lockedGap?: boolean }).__lockedGap = false;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    }
  });

  it('X pe player curata si notificarea telefonului (nu mai ramane „pe Play” cu minutele care curg)', async () => {
    const ms = { playbackState: 'playing', metadata: {} as unknown, setPositionState: jest.fn(), setActionHandler: jest.fn() };
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: ms });
    try {
      await hub.playFrom('c', four, 0);
      hub.stop();
      expect(ms.playbackState).toBe('none');
      expect(ms.metadata).toBeNull();
      expect(ms.setPositionState).toHaveBeenCalledWith();
    } finally {
      delete (navigator as unknown as { mediaSession?: unknown }).mediaSession;
    }
  });

  it('o marturie fara audio pregenerat NU se genereaza live: playerul arata „lipseste” si nu porneste nimic', async () => {
    const { loadSpeechText } = jest.requireMock('@/lib/blogSpeech') as { loadSpeechText: jest.Mock };
    const f = global.fetch as jest.Mock;
    f.mockImplementation((url: string) => Promise.resolve({ json: () => Promise.resolve(String(url).includes('client-error') ? {} : { audioUrl: null }) }));
    try {
      const m = { slug: 'm-fara', audioSlug: 'm-fara', rawSlug: 'fara', table: 'testimonies', lang: 'de', title: 'Fara audio', href: '/marturii/m/fara' } as HubTrack;
      await hub.playBlog(m);
      await flush();
      expect(hub.getState().error).toBe(true);
      expect(hub.getState().missing).toBe(true);
      expect(loadSpeechText).not.toHaveBeenCalled();
      expect(f.mock.calls.some((c) => String(c[0]).includes('/api/client-error'))).toBe(true);
    } finally {
      f.mockImplementation(() => Promise.resolve({ json: () => Promise.resolve({ audioUrl: 'http://x/a.mp3' }) }));
    }
  });

  it('X pe player lasa „urechea” R.; atingerea o readuce pe pauza, in aceeasi lista si piesa', async () => {
    await hub.playFrom('c', four, 1);
    hub.stop();
    const st = hub.getState();
    expect(st.track).toBeNull();
    expect(st.closed?.track.slug).toBe('m-t2');
    hub.reopen();
    const back = hub.getState();
    expect(back.track?.slug).toBe('m-t2');
    expect(back.restored).toBe(true);
    expect(back.listIndex).toBe(1);
    expect(back.closed).toBeNull();
  });

  it('Pauza in timpul celor 2 secunde opreste lista (nu porneste singura mai tarziu)', async () => {
    await hub.playFrom('c', four, 0);
    const a = FakeAudio.last!;
    a.finish();
    hub.toggle(false);
    expect(hub.getState().gap).toBe(false);
    a.finish();
    await flush();
    expect(idx()).toBe(0);
  });

  it('„Ascultă capitolul" continua de unde ai ramas in lista; la sfarsitul listei reincepe de la inceput', async () => {
    await hub.playList(four, 'ch1');
    await hub.next();
    await hub.next();
    FakeAudio.last!.currentTime = 50;
    FakeAudio.last!.pause();
    hub.stop();
    await hub.playList(four, 'ch1');
    expect(idx()).toBe(2);
    expect(FakeAudio.last!.currentTime).toBe(0); // locul se aplica la incarcarea metadatelor
    hub.stop();
    expect(JSON.parse(localStorage.getItem('radikalListPos:ch1')!).slug).toBe('m-t3');
  });

  it('lista ta personalizata nu e inlocuita de alte liste si se poate relua', async () => {
    hub.enqueue(track(7));
    hub.enqueue(track(8));
    await hub.playFrom('rec', four, 1);
    expect(hub.getState().listId).toBe('rec');
    expect(hub.getState().queue.map((q) => q.slug)).toEqual(['m-t7', 'm-t8']);
    await hub.playCustom();
    expect(hub.getState().listId).toBe('custom');
    expect(hub.getState().list.map((q) => q.slug)).toEqual(['m-t7', 'm-t8']);
  });
});
