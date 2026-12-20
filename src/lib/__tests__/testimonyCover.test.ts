jest.mock('@/lib/supabase', () => ({ getSupabaseClient: () => ({}) }));
jest.mock('@/hooks/useSectionNames', () => ({ useSectionNames: () => ({}) }));
jest.mock('@/lib/uiSettings', () => ({ useUiSettings: () => ({}) }));

import { toRoman, chapterBadge, chapterShort } from '@/hooks/useTestimonyCover';

describe('coperta Zeugnisse: cifra capitolului', () => {
  it('scrie cifre romane', () => {
    expect([1, 2, 4, 9, 14].map(toRoman)).toEqual(['I', 'II', 'IV', 'IX', 'XIV']);
  });
  it('ia cifra din „Kapitel 2”, iar Prolog ramane cu litera P', () => {
    expect(chapterBadge('Kapitel 2: Der alte Elisei – Kindheit')).toBe('II');
    expect(chapterBadge('Prolog')).toBe('P');
  });
  it('taie numele capitolului la prima parte', () => {
    expect(chapterShort('Kapitel 1: Der alte Elisei – K…')).toBe('Kapitel 1');
    expect(chapterShort('Prolog')).toBe('Prolog');
  });
});
