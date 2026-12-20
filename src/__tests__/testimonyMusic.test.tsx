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
  preload = '';
  dataset: Record<string, string> = {};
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

beforeEach(() => {
  jest.useFakeTimers();
  instances.length = 0;
  (global as unknown as { Audio: unknown }).Audio = FakeAudio;
  hubState = { track: testimony, playing: true, gap: false, external: false };
  settings = { testMusic: music };
});
afterEach(() => jest.useRealTimers());

describe('muzica de fundal la Zeugnisse', () => {
  it('canta sub vocea unei marturii, la volumul ales', () => {
    render(<TestimonyMusic />);
    expect(instances).toHaveLength(1);
    expect(instances[0].paused).toBe(false);
    expect(instances[0].volume).toBeCloseTo(0.2);
    expect(instances[0].loop).toBe(true);
  });

  it('se opreste dupa o mica asteptare cand vocea se opreste', () => {
    const { rerender } = render(<TestimonyMusic />);
    hubState = { ...hubState, playing: false };
    rerender(<TestimonyMusic />);
    expect(instances[0].paused).toBe(false);
    act(() => {
      jest.advanceTimersByTime(1600);
    });
    expect(instances[0].paused).toBe(true);
  });

  it('nu canta la un blog, nici cand e dezactivata, nici cand reels / povestea au sunetul', () => {
    hubState = { ...hubState, track: { slug: 'der-weg', table: 'blog_posts' } };
    const { rerender } = render(<TestimonyMusic />);
    expect(instances[0]?.paused ?? true).toBe(true);
    hubState = { track: testimony, playing: true, gap: false, external: true };
    rerender(<TestimonyMusic />);
    expect(instances[0]?.paused ?? true).toBe(true);
    hubState = { track: testimony, playing: true, gap: false, external: false };
    settings = { testMusic: { ...music, enabled: false } };
    rerender(<TestimonyMusic />);
    expect(instances[0]?.paused ?? true).toBe(true);
  });

  it('daca s-au ales doar anumite marturii, canta doar la acelea', async () => {
    settings = { testMusic: { ...music, scope: 'selected', slugs: ['alta'] } };
    const { rerender } = render(<TestimonyMusic />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(instances[0]?.paused ?? true).toBe(true);
    settings = { testMusic: { ...music, scope: 'selected', sectionIds: ['r1'] } };
    rerender(<TestimonyMusic />);
    expect(instances[0].paused).toBe(false);
  });
});
