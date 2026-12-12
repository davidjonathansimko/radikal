import { test, expect, type Page } from '@playwright/test';

// Stilul „launcher" (ales din admin): doar pe telefon, cu datele simulate, ca testul sa nu depinda de baza de date.
async function setup(page: Page) {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => {
    sessionStorage.setItem('radikalGuestMode', '1');
    localStorage.setItem('radikalOnboardingDone', '1');
    localStorage.setItem('radikal-language', 'ro');
    localStorage.setItem('radikalSelectedLanguage', 'ro');
    localStorage.setItem('cookie-consent', JSON.stringify({ necessary: true, analytics: false, marketing: false, timestamp: Date.now() }));
  });
  await page.route('**/rest/v1/site_content*', (r) => {
    if (!r.request().url().includes('ui_settings')) return r.continue();
    const value = { appLayout: 'launcher' };
    const single = (r.request().headers()['accept'] || '').includes('object');
    return r.fulfill({ json: single ? { value } : [{ value }] });
  });
  await page.route('**/rest/v1/page_settings*', (r) =>
    r.fulfill({ json: [{ page_id: 'reels', enabled: true }, { page_id: 'guest_read', enabled: true }, { page_id: 'guest_access', enabled: true }] }),
  );
  await page.route('**/rest/v1/categories*', (r) => r.fulfill({ json: [] }));
  const titles = ['Ana', 'Baiatul', 'Cuvantul', 'Dragostea', 'Evanghelia', 'Frica', 'Gandul', 'Harul', 'Isus', 'Lumina', 'Mantuirea', 'Nadejdea', 'Omul', 'Pacea', 'Rugaciunea', 'Scoala', 'Tara', 'Viata', 'Zidul'];
  await page.route('**/rest/v1/blog_posts*', (r) =>
    r.fulfill({ json: titles.map((title, i) => ({ id: `b${i}`, slug: `b${i}`, title, image_url: null, created_at: `2026-0${(i % 9) + 1}-1${i % 9}T00:00:00Z`, category_ids: [] })) }),
  );
}

test('launcher: pagina principala fara bara de sus, cu rubrici', async ({ page }) => {
  await setup(page);
  await page.goto('/');
  await expect(page.locator('#launcher-home')).toBeVisible();
  await expect(page.locator('[data-mobile-nav="top"]')).toHaveCount(0);
  await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
  await expect(page.locator('#launcher-home a[href="/reels"]')).toBeVisible();
  // „Mai mult" deschide meniul complet, cu bara de sus (X de inchidere).
  await page.locator('#launcher-home button').click();
  await expect(page.locator('[data-mobile-nav="top"]')).toBeVisible();
});

test('launcher: Blogs cu alfabetul val care sare la litera aleasa', async ({ page }) => {
  await setup(page);
  await page.goto('/blogs');
  await expect(page.getByTestId('launcher-blogs')).toBeVisible();
  await expect(page.locator('[data-mobile-nav="top"]')).toBeVisible();
  const rail = page.getByTestId('alphabet-wave');
  await expect(rail).toBeVisible();
  const box = (await rail.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + box.height * 0.6, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
