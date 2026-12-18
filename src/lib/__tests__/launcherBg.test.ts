import { LAUNCHER_CUSTOM_DEFAULTS, launcherImage, smokeMask, softFade, splitReference } from '@/lib/launcherBg';

const base = LAUNCHER_CUSTOM_DEFAULTS['hero-dark'];

describe('launcherImage', () => {
  it('foloseste imaginea aleasa din admin, cu culoarea de text potrivita', () => {
    expect(launcherImage('hero', 'dark', 14)).toEqual({ src: '/14.jpg', tone: 'light', optimized: true });
    expect(launcherImage('hero', 'light', 4)).toEqual({ src: '/4.jpg', tone: 'dark', optimized: true });
  });

  it('imaginea proprie are prioritate; doar Supabase trece prin optimizator', () => {
    const own = 'https://abc.supabase.co/storage/v1/object/public/reels-media/launcher/x.jpg';
    expect(launcherImage('hero', 'dark', 14, { ...base, url: own })).toMatchObject({ src: own, tone: 'dark', optimized: true });
    expect(launcherImage('hero', 'dark', 14, { ...base, url: 'https://example.com/a.jpg', tone: 'light' })).toMatchObject({ tone: 'light', optimized: false });
    expect(launcherImage('hero', 'dark', 14, base).src).toBe('/14.jpg');
  });

  it('imaginea proprie editata primeste filtrul cu lumina, contrast si efecte', () => {
    const own = 'https://abc.supabase.co/storage/v1/object/public/reels-media/launcher/x.jpg';
    const edited = { ...base, url: own, brightness: 120, blur: 3, fx: { ...base.fx, effectBw: true, effectSepia: true, sepiaIntensity: 20 } };
    const { filter, fx } = launcherImage('hero', 'dark', 0, edited);
    expect(filter).toContain('brightness(120%)');
    expect(filter).toContain('blur(3px)');
    expect(filter).toContain('grayscale(1)');
    expect(filter).toContain('sepia(20%)');
    expect(fx?.effectBw).toBe(true);
    // Needitata: fara filtru.
    expect(launcherImage('hero', 'dark', 0, { ...base, url: own }).filter).toBeUndefined();
  });

  it('alege singur imaginea, dupa stil si tema, cand e „Auto" sau alegerea nu e valida', () => {
    expect(launcherImage('vertical', 'dark', 0).src).toBe('/27.jpg');
    expect(launcherImage('vertical', 'light', undefined).src).toBe('/21.jpg');
    expect(launcherImage('wallpaper', 'dark', 99).src).toBe('/10.jpg');
  });
});

describe('splitReference', () => {
  it('desparte cartea de capitol si verset', () => {
    expect(splitReference('Offenbarung 3:16')).toEqual({ book: 'Offenbarung', nums: '3:16' });
    expect(splitReference('Judas 1,2')).toEqual({ book: 'Judas', nums: '1,2' });
    expect(splitReference('Psalm')).toEqual({ book: 'Psalm', nums: '' });
  });
});

describe('gradiente fara linii', () => {
  const alphas = (css: string) => Array.from(css.matchAll(/rgba\(\d+,\d+,\d+,([\d.]+)\)/g)).map((m) => Number(m[1]));

  it('softFade scade monoton de la opacitatea data la zero', () => {
    const a = alphas(softFade('0,0,0', 0.2));
    expect(a[0]).toBeCloseTo(0.2, 3);
    expect(a[a.length - 1]).toBe(0);
    a.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual(a[i]));
  });

  it('smokeMask tine imaginea plina pana la prag, apoi o topeste pana la transparent', () => {
    const css = smokeMask(0.4);
    expect(css).toContain('#000 40.0%');
    const a = alphas(css);
    expect(a[0]).toBe(1);
    expect(a[a.length - 1]).toBe(0);
    a.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual(a[i]));
  });
});
