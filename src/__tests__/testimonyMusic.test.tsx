import React from 'react';
import { render, act } from '@testing-library/react';

let hubState: Record<string, unknown> = {};
let settings: Record<string, unknown> = {};

jest.mock('@/lib/audioHub', () => ({ useAudioHub: () => hubState }));
jest.mock('@/lib/uiSettings', () => ({ useUiSettings: () => settings }));
jest.mock('@/lib/testimonyCatalog', () => ({ fetchTestimonyMeta: () => Promise.resolve({ 'm-unu': { chapterId: 'c1', num: 0, rubricId: 'r1', image: null, chain: ['c1', 'r1'] } }) }));

import TestimonyMusic from '@/components/TestimonyMusic';

const instances: FakeAudio[] = [];
class FakeAudio {
  volume = 1;
  loop = false;
  paused = true;
  ended = false;
  currentTime = 0;
  duration = NaN;
  preload = '';
  constructor(public src: string) {
    instances.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const music = { enabled: true, url: 'http://x/m.mp3', volume: 20, scope: 'all', sectionIds: [], slugs: [], fade: false, restart: false };
const testimony = { slug: 'm-unu', rawSlug: 'unu', table: 'testimonies' };
const playing = () => instances.some((i) => !i.paused);

beforeEach(() => {
  jest.useFakeTimers();
  instances.length = 0;
  (global as unknown as { Audio: unknown }).Audio = FakeAudio;
  hubState = { track: testimony, playing: true, gap: false, loading: false, external: false };
  settings = { testMusic: music };
});
afterEach(() => jest.useRealTimers());

describe('muzica de fundal la Zeugnisse', () => {
  it('canta sub vocea unei marturii, la volumul ales', () => {
    render(<TestimonyMusic />);
    expect(instances[0].paused).toBe(false);
    expect(instances[0].volume).toBeCloseTo(0.2);
  });

  it('volumul ales se schimba pe loc, cat canta melodia', () => {
    const { rerender } = render(<TestimonyMusic />);
    expect(instances[0].volume).toBeCloseTo(0.2);
    settings = { testMusic: { ...music, volume: 70 } };
    rerender(<TestimonyMusic />);
    expect(instances[0].volume).toBeCloseTo(0.7);
    settings = { testMusic: { ...music, volume: 5 } };
    rerender(<TestimonyMusic />);
    expect(instances[0].volume).toBeCloseTo(0.05);
  });

  it('se opreste pe loc cand vocea se opreste (pauza, X, sfarsit)', () => {
    const { rerender } = render(<TestimonyMusic />);
    hubState = { ...hubState, playing: false };
    rerender(<TestimonyMusic />);
    expect(playing()).toBe(false);
  });

  it('nu se opreste intre doua marturii, cat sunetul urmatoarei se incarca', () => {
    const { rerender } = render(<TestimonyMusic />);
    hubState = { ...hubState, playing: false, loading: true };
    rerender(<TestimonyMusic />);
    expect(playing()).toBe(true);
  });

  it('curge fara tresariri: aproape de sfarsit, a doua trecere incepe deja si se amesteca', () => {
    render(<TestimonyMusic />);
    const [a, b] = instances;
    a.duration = 20;
    a.currentTime = 10;
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(b.paused).toBe(true);
    a.currentTime = 18;
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(b.paused).toBe(false);
    expect(a.paused).toBe(false);
  });

  it('nu canta la un blog, nici cand e dezactivata, nici cand reels / povestea au sunetul', () => {
    hubState = { ...hubState, track: { slug: 'der-weg', table: 'blog_posts' } };
    const { rerender } = render(<TestimonyMusic />);
    expect(playing()).toBe(false);
    hubState = { track: testimony, playing: true, gap: false, loading: false, external: true };
    rerender(<TestimonyMusic />);
    expect(playing()).toBe(false);
    hubState = { track: testimony, playing: true, gap: false, loading: false, external: false };
    settings = { testMusic: { ...music, enabled: false } };
    rerender(<TestimonyMusic />);
    expect(playing()).toBe(false);
  });

  it('daca s-au ales doar anumite marturii, canta doar la acelea', async () => {
    settings = { testMusic: { ...music, scope: 'selected', slugs: ['alta'] } };
    const { rerender } = render(<TestimonyMusic />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(playing()).toBe(false);
    settings = { testMusic: { ...music, scope: 'selected', sectionIds: ['r1'] } };
    rerender(<TestimonyMusic />);
    expect(playing()).toBe(true);
  });
});
