import React from 'react';
import { render, act, fireEvent, waitFor } from '@testing-library/react';

let settings: Record<string, unknown> = {};
let session: { user: { id: string; app_metadata?: { role?: string } } } | null = null;
let authListener: ((event: string, s: unknown) => void) | null = null;

jest.mock('@/lib/uiSettings', () => ({ useUiSettings: () => settings }));
jest.mock('@/lib/supabase', () => ({
  createClient: () => ({
    auth: {
      getSession: () => Promise.resolve({ data: { session } }),
      onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
        authListener = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
  }),
}));

import ScreenGuard from '@/components/ScreenGuard';

const reader = { id: 'a1b2c3d4-0000-0000-0000-000000000000' };
const admin = { id: 'ffffffff-0000-0000-0000-000000000000', app_metadata: { role: 'admin' } };

const cover = () => document.querySelector('[data-screen-cover]');
const mark = () => document.querySelector('[data-screen-watermark]');
const guardStyle = () => document.querySelector('style[data-screen-guard]');

async function mount() {
  const utils = render(<ScreenGuard />);
  await act(async () => {
    await Promise.resolve();
  });
  return utils;
}

let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  jest.useFakeTimers();
  settings = { screenGuard: true, screenWatermark: false };
  session = { user: reader };
  authListener = null;
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
});
afterEach(() => jest.useRealTimers());

describe('ScreenGuard', () => {
  it('adminul e scutit complet: nimic in DOM, nici acoperire la PrintScreen', async () => {
    session = { user: admin };
    settings = { screenGuard: true, screenWatermark: true };
    const { container } = await mount();
    fireEvent.keyDown(window, { key: 'PrintScreen' });
    visibility = 'hidden';
    fireEvent(document, new Event('visibilitychange'));
    expect(container.innerHTML).toBe('');
    expect(guardStyle()).toBeNull();
    expect(cover()).toBeNull();
    expect(mark()).toBeNull();
  });

  it('cititorul primeste protectie la tiparire si acoperire 2,5 s la PrintScreen', async () => {
    await mount();
    expect(guardStyle()?.innerHTML).toContain('@media print');
    expect(cover()).toBeNull();

    fireEvent.keyDown(window, { key: 'PrintScreen' });
    expect(cover()).not.toBeNull();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('');

    act(() => {
      jest.advanceTimersByTime(2600);
    });
    expect(cover()).toBeNull();
  });

  it('Ctrl+P si Ctrl+S sunt oprite si acopera ecranul', async () => {
    await mount();
    const ev = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, cancelable: true, bubbles: true });
    act(() => {
      window.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(cover()).not.toBeNull();
  });

  it('acopera pagina cand fila e ascunsa si o elibereaza imediat la intoarcere', async () => {
    await mount();
    visibility = 'hidden';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cover()).not.toBeNull();
    visibility = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cover()).toBeNull();
  });

  it('pe desktop acopera la pierderea focusului si elibereaza la focus', async () => {
    await mount();
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(cover()).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(cover()).toBeNull();
  });

  it('pe ecran tactil pierderea focusului nu acopera nimic', async () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    await mount();
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(cover()).toBeNull();
  });

  it('blocheaza meniul contextual si tragerea imaginilor, nu a textului', async () => {
    await mount();
    const img = document.createElement('img');
    const text = document.createElement('p');
    document.body.append(img, text);
    const onImg = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const onText = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    img.dispatchEvent(onImg);
    text.dispatchEvent(onText);
    expect(onImg.defaultPrevented).toBe(true);
    expect(onText.defaultPrevented).toBe(false);
    await waitFor(() => expect(img.getAttribute('draggable')).toBe('false'));
  });

  it('cu protectia oprita dispare tot, live', async () => {
    settings = { screenGuard: true, screenWatermark: true };
    const { rerender, container } = await mount();
    fireEvent.keyDown(window, { key: 'PrintScreen' });
    expect(cover()).not.toBeNull();
    expect(mark()).not.toBeNull();

    settings = { screenGuard: false, screenWatermark: true };
    rerender(<ScreenGuard />);
    expect(container.innerHTML).toBe('');
    expect(guardStyle()).toBeNull();
    expect(cover()).toBeNull();
    expect(mark()).toBeNull();
  });

  it('filigranul apare doar cu screenWatermark si poarta un fragment de cont, nu emailul', async () => {
    const { rerender } = await mount();
    expect(mark()).toBeNull();

    settings = { screenGuard: true, screenWatermark: true };
    rerender(<ScreenGuard />);
    const el = mark() as HTMLElement;
    expect(el).not.toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.style.pointerEvents).toBe('none');
    expect(decodeURIComponent(el.getAttribute('style') || el.style.backgroundImage)).toContain('RADIKAL. · a1b2c3');
  });

  it('daca cititorul devine admin (login), protectia se retrage', async () => {
    settings = { screenGuard: true, screenWatermark: true };
    await mount();
    expect(mark()).not.toBeNull();
    act(() => {
      authListener?.('SIGNED_IN', { user: admin });
    });
    expect(mark()).toBeNull();
    expect(guardStyle()).toBeNull();
  });
});
