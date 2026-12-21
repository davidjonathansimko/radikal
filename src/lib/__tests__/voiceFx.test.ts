import { inFxScope, voiceFxFor } from '@/lib/voiceFx';
import type { VoiceFx } from '@/lib/uiSettings';

let current: VoiceFx | undefined;
jest.mock('@/lib/uiSettings', () => ({ getUiSettingsSync: () => ({ voiceFx: current }) }));
jest.mock('@/lib/audioCatalog', () => ({ fetchCatalog: jest.fn().mockResolvedValue({ series: [] }) }));
jest.mock('@/lib/testimonyCatalog', () => ({ fetchTestimonyMeta: jest.fn().mockResolvedValue({}) }));

const base: VoiceFx = { mode: 'phone', scope: 'all', blogs: true, testimonies: true, seriesIds: [], sectionIds: [] };

describe('voiceFx: unde se aude filtrul', () => {
  it('„peste tot” si „off”', () => {
    current = base;
    expect(voiceFxFor({ slug: 'un-blog' })).toBe('phone');
    expect(voiceFxFor({ slug: 'm-unu', table: 'testimonies' })).toBe('phone');
    current = { ...base, mode: 'off' };
    expect(voiceFxFor({ slug: 'un-blog' })).toBe('off');
    current = undefined;
    expect(voiceFxFor({ slug: 'un-blog' })).toBe('off');
  });

  it('„doar la ce aleg eu”: bloguri da, marturii nu', () => {
    const fx: VoiceFx = { ...base, scope: 'selected', blogs: true, testimonies: false };
    expect(inFxScope(fx, { slug: 'un-blog' })).toBe(true);
    expect(inFxScope(fx, { slug: 'm-unu' })).toBe(false);
  });

  it('marturiile intra doar daca e bifat „toate”; fara capitole incarcate nu intra', () => {
    expect(inFxScope({ ...base, scope: 'selected', blogs: false, testimonies: true }, { slug: 'm-unu' })).toBe(true);
    expect(inFxScope({ ...base, scope: 'selected', blogs: false, testimonies: false, sectionIds: ['c1'] }, { slug: 'm-unu' })).toBe(false);
    expect(inFxScope({ ...base, scope: 'selected', blogs: false, testimonies: false }, { slug: 'un-blog' })).toBe(false);
  });
});
