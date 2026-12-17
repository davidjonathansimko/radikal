import { renderHook, waitFor } from '@testing-library/react';
import { useRowTitles } from '@/hooks/useRowTitles';

const translateBatch = jest.fn(async (texts: string[], lang: string) => texts.map((t) => `${t} [${lang}]`));
jest.mock('@/hooks/useTranslation', () => ({ useTranslation: () => ({ translateBatch }) }));

describe('useRowTitles', () => {
  it('traduce din nou titlurile cand se schimba limba (nu le pastreaza pe cele din limba veche)', async () => {
    const rows = [{ id: 'a', title: 'Calea' }];
    const { result, rerender } = renderHook(({ lang }) => useRowTitles(rows, lang), { initialProps: { lang: 'de' } });
    await waitFor(() => expect(result.current(rows[0])).toBe('Calea [de]'));

    rerender({ lang: 'en' });
    await waitFor(() => expect(result.current(rows[0])).toBe('Calea [en]'));

    rerender({ lang: 'ru' });
    await waitFor(() => expect(result.current(rows[0])).toBe('Calea [ru]'));
  });
});
