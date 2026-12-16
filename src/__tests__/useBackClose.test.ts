import { renderHook } from '@testing-library/react';
import { useBackClose } from '@/hooks/useBackClose';

describe('useBackClose (butonul inapoi al telefonului)', () => {
  it('pune un semn in istoric si apeleaza onClose la „inapoi"', () => {
    const onClose = jest.fn();
    renderHook(() => useBackClose(true, onClose));
    expect(window.history.state).toMatchObject({ radikalBackClose: expect.any(Number) });
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('nu face nimic cat timp fereastra e inchisa', () => {
    const before = window.history.length;
    renderHook(() => useBackClose(false, jest.fn()));
    expect(window.history.length).toBe(before);
  });

  it('scoate singur semnul cand fereastra se inchide altfel', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});
    const { rerender } = renderHook(({ active }) => useBackClose(active, jest.fn()), { initialProps: { active: true } });
    rerender({ active: false });
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });
});
