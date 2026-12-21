import {
  GUEST_BLOCKED_PREFIX,
  applyGuestRulesToEnabled,
  canListenWith,
  contentPageForTrack,
  guestMayRead,
  guestPageState,
  guestPathAllowed,
  pageIdForPath,
  parseGuestRules,
  DEFAULT_GUEST_RULES,
} from '@/lib/guestAccess';
import { canListen, blockedListen, setGuestRules, LOGIN_REQUIRED_EVENT } from '@/lib/listenGate';
import { GUEST_MODE_KEY } from '@/hooks/useGuestMode';

const row = (page_id: string, enabled: boolean) => ({ page_id, enabled });

describe('parseGuestRules', () => {
  it('keeps the old defaults when nothing is configured', () => {
    expect(parseGuestRules([])).toEqual({ access: true, read: false, pages: {} });
    expect(parseGuestRules(null)).toEqual(DEFAULT_GUEST_RULES);
  });

  it('reads the global switches and the per-page rows', () => {
    const r = parseGuestRules([
      row('guest_access', false),
      row('guest_read', true),
      row('guest_page:copii', false),
      row('guest_page:news', true),
      row('andacht', true),
    ]);
    expect(r.access).toBe(false);
    expect(r.read).toBe(true);
    expect(r.pages).toEqual({ copii: false, news: true });
  });
});

describe('page rules', () => {
  const rules = parseGuestRules([row('guest_page:marturii', false)]);

  it('maps paths to configurable pages', () => {
    expect(pageIdForPath('/blogs')).toBe('blogs');
    expect(pageIdForPath('/blogs/some-post')).toBe('blogs');
    expect(pageIdForPath('/marturii/m/abc?x=1')).toBe('marturii');
    expect(pageIdForPath('/andacht/a/x')).toBe('andacht');
    expect(pageIdForPath('/')).toBeNull();
    expect(pageIdForPath('/impressum')).toBeNull();
    expect(pageIdForPath('/auth/login')).toBeNull();
    expect(pageIdForPath('/blogsfoo')).toBeNull();
  });

  it('blocks only pages explicitly set to false', () => {
    expect(guestPathAllowed(rules, '/marturii/m/abc')).toBe(false);
    expect(guestPathAllowed(rules, '/blogs')).toBe(true);
    expect(guestPathAllowed(rules, '/impressum')).toBe(true);
    expect(guestPathAllowed(DEFAULT_GUEST_RULES, '/marturii')).toBe(true);
  });

  it('resolves the effective state', () => {
    expect(guestPageState(rules, 'marturii')).toBe('blocked');
    expect(guestPageState(DEFAULT_GUEST_RULES, 'blogs')).toBe('list-only');
    expect(guestPageState({ ...DEFAULT_GUEST_RULES, read: true }, 'blogs')).toBe('open');
    expect(guestPageState(DEFAULT_GUEST_RULES, 'about')).toBe('open');
    expect(guestPageState(DEFAULT_GUEST_RULES, 'andacht')).toBe('open');
  });

  it('removes blocked pages from the enabled set for guests and marks them', () => {
    const out = applyGuestRulesToEnabled(new Set(['andacht', 'reels']), parseGuestRules([row('guest_page:andacht', false), row('guest_page:about', false)]));
    expect(out.has('andacht')).toBe(false);
    expect(out.has('reels')).toBe(true);
    expect(out.has(`${GUEST_BLOCKED_PREFIX}andacht`)).toBe(true);
    expect(out.has(`${GUEST_BLOCKED_PREFIX}about`)).toBe(true);
  });
});

describe('listening rules', () => {
  const testimony = { slug: 'm-abc', href: '/marturii/m/abc' };
  const blog = { slug: 'post', table: 'blog_posts' };
  const chapter = { slug: 'copii-x', href: '/copii/a/x' };
  const andacht = { slug: 'andacht-x', href: '/andacht/a/x' };

  it('classifies tracks by href, then table, then slug prefix', () => {
    expect(contentPageForTrack(testimony)).toBe('marturii');
    expect(contentPageForTrack({ slug: 'm-x', table: 'blog_posts', href: '/blogs/m-x' })).toBe('blogs');
    expect(contentPageForTrack({ slug: 'x', table: 'testimonies' })).toBe('marturii');
    expect(contentPageForTrack({ slug: 'm-x' })).toBe('marturii');
    expect(contentPageForTrack(chapter)).toBe('copii');
    expect(contentPageForTrack({ slug: 'whatever' })).toBe('blogs');
  });

  it('always allows logged-in users', () => {
    expect(canListenWith(null, false, testimony)).toBe(true);
  });

  it('blocks guests until the rules are loaded', () => {
    expect(canListenWith(null, true, testimony)).toBe(false);
    expect(canListenWith(null, true, andacht)).toBe(false);
  });

  it('follows the read switch for guests, like blog articles do', () => {
    expect(canListenWith(DEFAULT_GUEST_RULES, true, testimony)).toBe(false);
    expect(canListenWith(DEFAULT_GUEST_RULES, true, blog)).toBe(false);
    expect(canListenWith(DEFAULT_GUEST_RULES, true, chapter)).toBe(false);
    // Andachtul se poate citi si fara cont, deci si asculta.
    expect(canListenWith(DEFAULT_GUEST_RULES, true, andacht)).toBe(true);
    const open = { ...DEFAULT_GUEST_RULES, read: true };
    expect(canListenWith(open, true, testimony)).toBe(true);
    expect(canListenWith(open, true, chapter)).toBe(true);
  });

  it('a closed page blocks listening even when reading is on', () => {
    const rules = parseGuestRules([row('guest_read', true), row('guest_page:marturii', false), row('guest_page:andacht', false)]);
    expect(guestMayRead(rules, 'marturii')).toBe(false);
    expect(canListenWith(rules, true, testimony)).toBe(false);
    expect(canListenWith(rules, true, andacht)).toBe(false);
    expect(canListenWith(rules, true, blog)).toBe(true);
  });
});

describe('listenGate (module cache)', () => {
  afterEach(() => {
    sessionStorage.clear();
    setGuestRules(null);
  });

  it('logged-in users can listen with an empty cache', () => {
    expect(canListen({ slug: 'm-abc', href: '/marturii/m/abc' })).toBe(true);
  });

  it('guests cannot listen until the cache is filled, then follow the rules', () => {
    sessionStorage.setItem(GUEST_MODE_KEY, '1');
    expect(canListen({ slug: 'm-abc' })).toBe(false);
    setGuestRules({ ...DEFAULT_GUEST_RULES, read: true });
    expect(canListen({ slug: 'm-abc' })).toBe(true);
    setGuestRules(parseGuestRules([row('guest_read', true), row('guest_page:marturii', false)]));
    expect(canListen({ slug: 'm-abc' })).toBe(false);
  });

  it('blockedListen opens the login wall for guests only', () => {
    const seen: unknown[] = [];
    const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener(LOGIN_REQUIRED_EVENT, on);
    blockedListen({ slug: 'm-abc' });
    expect(seen).toHaveLength(0);
    sessionStorage.setItem(GUEST_MODE_KEY, '1');
    blockedListen({ slug: 'm-abc', href: '/marturii/m/abc' });
    expect(seen).toEqual([{ slug: 'm-abc', href: '/marturii/m/abc', table: undefined }]);
    window.removeEventListener(LOGIN_REQUIRED_EVENT, on);
  });
});
