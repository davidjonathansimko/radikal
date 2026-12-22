import { test, expect, type Page } from '@playwright/test';

// Stilul „launcher" (ales din admin): doar pe telefon, cu datele simulate, ca testul sa nu depinda de baza de date.
async function setup(page: Page, layout = 'launcher', rawExtra: Record<string, unknown> = {}, viewport = { width: 390, height: 800 }) {
  // `tour: true` lasa tutorialele pornite; altfel sunt marcate ca vazute, ca sa nu acopere pagina in teste.
  const { tour, ...extra } = rawExtra;
  await page.setViewportSize(viewport);
  if (!tour) {
    await page.addInitScript(() => {
      for (const id of ['home-launcher-n', 'home-launcher2-n', 'home-launcher3-l', 'home-launcher3-n', 'home-launcher4-l', 'home-launcher4-n', 'home-launcher4b-l', 'home-launcher4b-n', 'launcher-blogs-1', 'launcher-marturii-1']) {
        localStorage.setItem(`radikalTour:${id}`, '1');
      }
    });
  }
  await page.addInitScript(() => {
    sessionStorage.setItem('radikalGuestMode', '1');
    sessionStorage.setItem('radikal-marturii-active', '1');
    localStorage.setItem('radikalOnboardingDone', '1');
    localStorage.setItem('radikal-language', 'ro');
    localStorage.setItem('radikalSelectedLanguage', 'ro');
    localStorage.setItem('cookie-consent', JSON.stringify({ necessary: true, analytics: false, marketing: false, timestamp: Date.now() }));
  });
  await page.route('**/rest/v1/site_content*', (r) => {
    if (!r.request().url().includes('ui_settings')) return r.continue();
    const value = { appLayout: layout, ...extra };
    const single = (r.request().headers()['accept'] || '').includes('object');
    return r.fulfill({ json: single ? { value } : [{ value }] });
  });
  await page.route('**/rest/v1/testimony_sections*', (r) =>
    r.fulfill({
      json: [
        { id: 's1', slug: 'asa', parent_id: null, name_ro: 'Așa a lucrat Dumnezeu', description_ro: 'Mărturii', sort_order: 1 },
        { id: 's2', slug: 'cap-1', parent_id: 's1', name_ro: 'Capitolul 1', sort_order: 1 },
        { id: 's3', slug: 'cap-2', parent_id: 's1', name_ro: 'Capitolul 2', sort_order: 2 },
      ],
    }),
  );
  await page.route('**/rest/v1/testimonies*', (r) =>
    r.fulfill({
      json: [
        { id: 't1', slug: 'unu', title: 'Primul punct', image_url: null, created_at: '2026-01-01T00:00:00Z', category_ids: [], section_ids: ['s2'] },
        { id: 't2', slug: 'doi', title: 'Al doilea punct', image_url: null, created_at: '2026-01-02T00:00:00Z', category_ids: [], section_ids: ['s3'] },
      ],
    }),
  );
  await page.route('**/rest/v1/page_settings*', (r) =>
    r.fulfill({ json: [{ page_id: 'reels', enabled: true }, { page_id: 'guest_read', enabled: true }, { page_id: 'guest_access', enabled: true }] }),
  );
  await page.route('**/rest/v1/categories*', (r) => r.fulfill({ json: [] }));
  const titles = ['Ana', 'Baiatul', 'Cuvantul', 'Dragostea', 'Evanghelia', 'Frica', 'Gandul', 'Harul', 'Isus', 'Lumina', 'Mantuirea', 'Nadejdea', 'Omul', 'Pacea', 'Rugaciunea', 'Scoala', 'Tara', 'Viata', 'Zidul'];
  await page.route('**/rest/v1/blog_posts*', (r) =>
    r.fulfill({ json: titles.map((title, i) => ({ id: `b${i}`, slug: `b${i}`, title, image_url: null, created_at: `2026-0${(i % 9) + 1}-1${i % 9}T00:00:00Z`, category_ids: [] })) }),
  );
}

// Ca in aplicatia instalata: main capata padding-ul lui din CSS global. Se reincearca daca pagina se reincarca o clipa.
async function pwaMode(page: Page) {
  await expect(async () => {
    await page.evaluate(() => document.documentElement.classList.add('pwa-mode'));
  }).toPass({ timeout: 8000 });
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

test('launcher: „Mehr” deschide meniul fara rubricile deja de pe pagina, iar „inapoi” il inchide', async ({ page }) => {
  await setup(page);
  await page.goto('/');
  await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
  await page.locator('#launcher-home button').click();
  const menu = page.locator('.mobile-menu-container');
  await expect(menu).toBeVisible();
  await expect(menu.locator('a[href="/blogs"]')).toHaveCount(0);
  await expect(menu.locator('a[href="/marturii"]')).toHaveCount(0);
  await expect(menu.getByText(/animat/i)).toHaveCount(0);
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#launcher-home')).toBeVisible();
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

test('launcher: Zeugnisse ca cuprins (titlu, capitole, puncte)', async ({ page }) => {
  await setup(page);
  await page.goto('/marturii');
  const tree = page.getByTestId('launcher-tree');
  await expect(tree).toBeVisible();
  // O singura rubrica principala se desface singura.
  await expect(tree.getByText('Capitolul 1')).toBeVisible();
  await expect(tree.getByText('Primul punct')).toHaveCount(0);
  await tree.getByRole('button', { name: /^Capitolul 1/ }).click();
  await expect(tree.getByText('Primul punct')).toBeVisible();
  // „A–Z" arata lista plata, cu alfabetul val.
  await page.getByRole('button', { name: 'A–Z' }).click();
  await expect(page.getByTestId('alphabet-wave')).toBeVisible();
  await expect(page.getByText('Al doilea punct')).toBeVisible();
});

test('launcher: Zeugnisse — butoane „ascultă” si rubricile ramase desfacute dupa reincarcare', async ({ page }) => {
  await setup(page);
  await page.goto('/marturii');
  const tree = page.getByTestId('launcher-tree');
  await expect(tree.getByTestId('listen-section')).toBeVisible();
  await expect(tree.getByTestId('listen-chapter').first()).toBeVisible();
  await tree.getByRole('button', { name: /^Capitolul 1/ }).click();
  await expect(tree.getByText('Primul punct')).toBeVisible();
  // Cuprinsul pastreaza ce era desfacut (ca la „inapoi" dintr-o marturie).
  await page.reload();
  await expect(page.getByTestId('launcher-tree').getByText('Primul punct')).toBeVisible();
});

test('launcher 02: versetul compact lasa toate rubricile la vedere', async ({ page }) => {
  await setup(page, 'launcher2');
  await page.goto('/');
  await expect(page.locator('#launcher-home')).toBeVisible();
  // Ca in aplicatia instalata (pwa-mode), unde `main` capata padding-ul lui din CSS global.
  await pwaMode(page);
  await page.waitForTimeout(1500);
  // Versetul sta sus (putin spatiu de la bara de stare), iar ultimul rand incape deasupra playerului mic.
  const verse = await page.locator('#launcher-home p').first().boundingBox();
  expect(verse!.y).toBeLessThan(60);
  const last = await page.locator('#launcher-home li').last().boundingBox();
  expect(last!.y + last!.height).toBeLessThan(560);
  // Daca totul incape, pagina principala nu se derulează.
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(overflow).toBeLessThanOrEqual(2);
});

test('launcher 03: panou gri si ultimele bloguri sub rubrici', async ({ page }) => {
  await setup(page, 'launcher3');
  await page.goto('/');
  await expect(page.locator('#launcher-home')).toBeVisible();
  const latest = page.getByTestId('launcher-latest');
  await latest.scrollIntoViewIfNeeded();
  await expect(latest.getByText('Ana', { exact: true })).toBeVisible();
  await expect(latest.getByRole('link', { name: /Toate blogurile/ })).toBeVisible();
  // Dedesubt, ultimele marturii (pana la 6); reels apar doar daca le pornesti din admin.
  const tests = page.getByTestId('launcher-latest-tests');
  await tests.scrollIntoViewIfNeeded();
  await expect(tests.getByText('Primul punct', { exact: true })).toBeVisible();
  await expect(page.getByTestId('launcher-latest-reels')).toHaveCount(0);
});

test('launcher 03: listele de sub rubrici se pornesc si se opresc din admin', async ({ page }) => {
  await setup(page, 'launcher3', { latestBlogs: false, latestTests: false });
  await page.goto('/');
  await expect(page.locator('#launcher-home')).toBeVisible();
  await expect(page.getByTestId('launcher-latest')).toHaveCount(0);
  await expect(page.getByTestId('launcher-latest-tests')).toHaveCount(0);
});

test('versetul zilei: „inapoi" de pe telefon inchide ecranul si te intoarce pe pagina anterioara', async ({ page }) => {
  await setup(page, 'launcher2');
  await page.route('**/rest/v1/page_settings*', (r) =>
    r.fulfill({ json: [{ page_id: 'verset', enabled: true }, { page_id: 'guest_read', enabled: true }, { page_id: 'guest_access', enabled: true }] }),
  );
  await page.route('**/rest/v1/daily_verses*', (r) => r.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.locator('#launcher-home')).toBeVisible();
  await page.locator('#launcher-home a[href="/verset"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test('launcher 04: imagine pe tot ecranul, rubricile curg la derulare', async ({ page }) => {
  await setup(page, 'launcher4');
  await page.goto('/');
  await expect(page.getByTestId('hero-title')).toBeVisible();
  await expect(page.locator('[data-mobile-nav="top"]')).toHaveCount(0);
  // Fara data si fara ora: doar „Versetul zilei" deasupra titlului.
  await expect(page.locator('#launcher-home').getByText('Versetul zilei')).toBeVisible();
  await expect(page.locator('#launcher-home a[href="/blogs"]').first()).not.toBeInViewport();
  await expect(page.getByRole('button', { name: /Descoperă mai mult/ })).toBeVisible();
  await expect(page.getByText('Derulează', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Descoperă mai mult/ }).click();
  await expect(page.locator('#launcher-home a[href="/blogs"]').first()).toBeInViewport();
  // Titlul s-a micsorat si s-a rotit pe marginea dreapta.
  await expect.poll(async () => page.getByTestId('hero-title').evaluate((el) => (el as HTMLElement).style.transform)).toContain('rotate(-90');
  // 04 A: doar rubricile, fara liste cu ultimele bloguri / marturii (ca la inceput).
  await expect(page.getByTestId('launcher-latest')).toHaveCount(0);
  await expect(page.getByTestId('launcher-latest-tests')).toHaveCount(0);
});

test('launcher 04: „Mehr entdecken” dispare la derulare, iar „inapoi” te lasa unde ai ramas', async ({ page }) => {
  await setup(page, 'launcher4');
  await page.goto('/');
  const more = page.getByRole('button', { name: /Descoperă mai mult/ });
  await expect(more).toBeVisible();
  await more.click();
  await expect(page.locator('#launcher-home a[href="/blogs"]').first()).toBeInViewport();
  await expect.poll(async () => more.evaluate((el) => Number(getComputedStyle(el.parentElement as HTMLElement).opacity))).toBeLessThan(0.05);
  await page.waitForTimeout(1200);
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(100);
  await page.locator('#launcher-home a[href="/blogs"]').first().click();
  await expect(page).toHaveURL(/\/blogs/);
  await page.goBack();
  await expect(page.locator('#launcher-home')).toBeVisible();
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThan(8);
  // Inapoi sus: butonul revine.
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => more.evaluate((el) => Number(getComputedStyle(el.parentElement as HTMLElement).opacity))).toBeGreaterThan(0.95);
  // Din logo (nu cu „inapoi”) se porneste mereu sus, la verset.
  await more.click();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await page.locator('#launcher-home a[href="/blogs"]').first().click();
  await expect(page).toHaveURL(/\/blogs/);
  await page.locator('[data-mobile-nav="top"] a[href="/"], header a[href="/"]').first().click();
  await expect(page.locator('#launcher-home')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThan(8);
});

test('launcher 04 A: titlul rotit ramane sus, pe marginea dreapta, tot timpul derularii', async ({ page }) => {
  await setup(page, 'launcher4');
  await page.goto('/');
  await expect(page.getByTestId('hero-title')).toBeVisible();
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => page.getByTestId('hero-title').evaluate((el) => (el as HTMLElement).style.transform)).toContain('rotate(-90');
  const top = await page.getByTestId('hero-title').evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(120);
});

test('launcher 04 B: dedesubt apar ultimele bloguri si marturii', async ({ page }) => {
  await setup(page, 'launcher4b');
  await page.goto('/');
  await expect(page.getByTestId('hero-title')).toBeVisible();
  await expect(page.getByTestId('launcher-latest')).toBeAttached();
  await expect(page.getByTestId('launcher-latest-tests')).toBeAttached();
});

test('tutorial: fiecare aspect al paginii principale are propriul tutorial', async ({ page }) => {
  await setup(page, 'launcher4', { tour: true });
  await page.addInitScript(() => {
    // Tutorialul lui 04 B a fost deja vazut: nu trebuie sa-l inlocuiasca pe cel al lui 04 A.
    localStorage.removeItem('radikalTour:home-launcher4-n');
    localStorage.setItem('radikalTour:home-launcher4b-l', '1');
  });
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Versetul zilei' })).toBeVisible({ timeout: 12000 });
});

test('tutorial: in stilul Launcher porneste si dupa „Repornește tutorialele” (fara tutorialul de intampinare)', async ({ page }) => {
  await setup(page, 'launcher4', { tour: true });
  await page.addInitScript(() => {
    localStorage.removeItem('radikalOnboardingDone');
    localStorage.removeItem('radikalTour:home-launcher4-n');
  });
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Versetul zilei' })).toBeVisible({ timeout: 12000 });
});

test('tutorial: lista Blogs in stil launcher are tutorialul ei', async ({ page }) => {
  await setup(page, 'launcher', { tour: true });
  await page.goto('/blogs');
  await expect(page.getByRole('dialog', { name: 'Sortare și filtre' })).toBeVisible({ timeout: 12000 });
});

test('launcher 04: fontul versetului se alege din admin', async ({ page }) => {
  await setup(page, 'launcher4', { heroVerseStyle: 'caps' });
  await page.goto('/');
  await expect(page.getByTestId('hero-title')).toBeVisible();
  const font = await page.locator('#launcher-home p').filter({ hasText: /\w{4}/ }).last().evaluate((el) => getComputedStyle(el).textTransform);
  expect(font).toBe('uppercase');
});

for (const layout of ['launcher5', 'launcher6']) {
  test(`${layout}: imagine, fara derulare, toate rubricile la vedere`, async ({ page }) => {
    await setup(page, layout);
    await page.goto('/');
    await expect(page.locator('#launcher-home')).toBeVisible();
    await pwaMode(page);
    await page.waitForTimeout(1200);
    await expect(page.locator('#launcher-home').getByText('Versetul zilei')).toBeVisible();
    await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeInViewport();
    await expect(page.locator('#launcher-home button').last()).toBeInViewport();
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(overflow).toBeLessThanOrEqual(2);
  });
}

test('launcher: Kontakt ascuns in lista, se poate porni din admin', async ({ page }) => {
  await setup(page, 'launcher2');
  await page.goto('/');
  await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
  await expect(page.locator('#launcher-home a[href="/contact"]')).toHaveCount(0);
  await page.unroute('**/rest/v1/site_content*');
  await setup(page, 'launcher2', { homeContact: true });
  await page.goto('/');
  await expect(page.locator('#launcher-home a[href="/contact"]')).toBeVisible();
});

for (const layout of ['launcher7', 'launcher8', 'launcher9']) {
  test(`${layout}: se vad versetul si rubricile`, async ({ page }) => {
    await setup(page, layout);
    await page.goto('/');
    await expect(page.locator('#launcher-home')).toBeVisible();
    await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
    await expect(page.locator('#launcher-home').getByText('Versetul zilei')).toBeVisible();
  });
}

test('desktop 02: panou fix in stanga cu rubricile, spatiu de lectura in dreapta', async ({ page }) => {
  await setup(page, 'classic', { desktopLayout: 'split' }, { width: 1366, height: 800 });
  await page.goto('/');
  const panel = page.getByTestId('desktop-split-panel');
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  expect(box.x).toBe(0);
  expect(Math.round(box.width)).toBe(420);
  await expect(panel.locator('a[href="/blogs"]')).toBeVisible();
  await expect(page.getByTestId('desktop-split-home')).toBeVisible();
  // Panoul nu dispare cand mergi pe alta pagina.
  await panel.locator('a[href="/blogs"]').click();
  await expect(page).toHaveURL(/\/blogs$/);
  await expect(panel).toBeVisible();
  await expect(panel.locator('a[href="/blogs"]')).toHaveAttribute('aria-current', 'page');
});

test('desktop 02: imaginea de fundal a panoului apare doar daca e pornita din admin', async ({ page }) => {
  await setup(page, 'launcher4', { desktopLayout: 'split' }, { width: 1366, height: 800 });
  await page.goto('/');
  const panel = page.getByTestId('desktop-split-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('img:not([alt="Radikal Logo"])')).toHaveCount(0);
  await page.unroute('**/rest/v1/site_content*');
  await setup(page, 'launcher4', { desktopLayout: 'split', desktopImages: true }, { width: 1366, height: 800 });
  await page.goto('/');
  await expect(panel.locator('img:not([alt="Radikal Logo"])').first()).toBeAttached();
});

test('player mic: casca din stanga e mereu la indemana, chiar daca nu s-a ascultat nimic', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.goto('/');
  await expect(page.getByTestId('mini-stub')).toBeVisible();
});

const lastTrack = { track: { slug: 'x', audioSlug: 'x', title: 'Titlu test', href: '/blogs/x', table: 'blog_posts', lang: 'ro' }, ratio: 0.1 };

test('player mic: viteza de redare apare doar daca e pornita din admin', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern', playbackSpeed: true });
  await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
  await page.goto('/');
  await page.locator('[data-tour="mini-player"] button').first().click();
  const speed = page.getByTestId('sheet-speed');
  await expect(speed).toBeVisible();
  await expect(speed).toContainText('1×');
  await speed.click();
  await expect(speed).toContainText('1,15×');
});

test('player mic: fara optiunea din admin nu exista buton de viteza', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
  await page.goto('/');
  await page.locator('[data-tour="mini-player"] button').first().click();
  await expect(page.getByTestId('sheet-shuffle')).toBeVisible();
  await expect(page.getByTestId('sheet-speed')).toHaveCount(0);
});

test('„Weiter hören”: cardul de pe pagina principala apare doar daca e pornit si exista ceva de reluat', async ({ page }) => {
  await setup(page, 'launcher2', { continueCard: true, miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.addInitScript(() =>
    localStorage.setItem('radikalContinue', JSON.stringify({ track: { slug: 'b1', audioSlug: 'b1', title: 'Titlu test', href: '/blogs/b1', table: 'blog_posts', lang: 'ro' }, ratio: 0.4, listIndex: 0, listId: 'single', listTitle: '', at: Date.now() })),
  );
  await page.goto('/');
  await expect(page.getByTestId('continue-card')).toContainText('Titlu test');
  await page.unroute('**/rest/v1/site_content*');
  await setup(page, 'launcher2', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.goto('/');
  await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
  await expect(page.getByTestId('continue-card')).toHaveCount(0);
});

test('„Meine Stellen”: lista e doar in meniul „Mehr”, nu pe pagina principala', async ({ page }) => {
  await setup(page, 'launcher', { bookmarks: true });
  await page.addInitScript(() =>
    localStorage.setItem('radikalBookmarks', JSON.stringify([{ id: 'a1', href: '/blogs/x', title: 'Titlu', quote: 'O propozitie salvata.', note: 'nota mea', at: Date.now() }])),
  );
  await page.goto('/');
  await expect(page.locator('#launcher-home a[href="/blogs"]')).toBeVisible();
  await expect(page.locator('#launcher-home a[href="/stellen"]')).toHaveCount(0);
  await page.locator('#launcher-home button').click();
  await expect(page.locator('.mobile-menu-container a[href="/stellen"]')).toBeVisible();
  await page.goto('/stellen');
  await expect(page.getByTestId('bookmark-item')).toContainText('O propozitie salvata.');
});

test('Zeugnisse: progresul pe capitole („1/1”) apare doar daca e pornit din admin', async ({ page }) => {
  await setup(page, 'launcher', { chapterProgress: true });
  await page.addInitScript(() => localStorage.setItem('radikalReadItems', JSON.stringify(['/marturii/m/unu'])));
  await page.goto('/marturii');
  const tree = page.getByTestId('launcher-tree');
  await expect(tree.getByRole('button', { name: /^Capitolul 1/ })).toContainText('1/1');
  await expect(tree.getByRole('button', { name: /^Capitolul 2/ })).toContainText('0/1');
});

test('Despre: textul scurt din admin inlocuieste povestea cinematografica', async ({ page }) => {
  await setup(page, 'classic', { aboutMode: 'short', aboutShort: { de: 'a', en: 'b', ro: 'Text scurt de test.\n\nAl doilea rand.', ru: 'c' } });
  await page.addInitScript(() => localStorage.setItem('radikalAboutIntroAt', String(Date.now())));
  await page.goto('/about');
  await page.locator('header button').first().click();
  await expect(page.getByTestId('about-short')).toContainText('Text scurt de test.');
  await page.getByRole('button', { name: /Închide/ }).click();
  await expect(page.getByTestId('about-short')).toHaveCount(0);
});

test('player mic: „Clar” — titlul intreg si coperta, iar dupa „Play” din Zeugnisse fereastra se deschide singura mare', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'clear' });
  await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
  await page.goto('/');
  await page.locator('[data-tour="mini-player"] button').first().click();
  await expect(page.getByTestId('clear-title')).toContainText('Titlu test');
  // Comenzile sunt fixe jos (in afara zonei care se deruleaza).
  await expect(page.getByTestId('pinned-controls').getByRole('button', { name: 'Play/Pause' })).toBeVisible();
});

test('player mic: „Deck” — antet fix sus si comenzi fixe jos', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'deck' });
  await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
  await page.goto('/');
  await page.locator('[data-tour="mini-player"] button').first().click();
  await expect(page.getByTestId('deck-top').getByTestId('deck-title')).toContainText('Titlu test');
  await expect(page.getByTestId('pinned-controls').getByRole('button', { name: 'Play/Pause' })).toBeVisible();
});

for (const [v, id, pinned] of [['deck2', 'deck-title', true], ['aura', 'aura-title', true], ['aura2', 'aura-title', true], ['auradeck', 'aura-title', true], ['aura3', 'aura-title', true], ['auradeck2', 'aura-title', true], ['thumb', 'thumb-title', true], ['clear00', 'clear-title', false]] as const) {
  test(`player mic: varianta „${v}” se deschide cu titlul piesei${pinned ? ' si comenzi fixe jos' : ', fara comenzi fixe'}`, async ({ page }) => {
    await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: v });
    await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
    await page.goto('/');
    await page.locator('[data-tour="mini-player"] button').first().click();
    await expect(page.getByTestId(id)).toContainText('Titlu test');
    await expect(page.getByTestId('pinned-controls')).toHaveCount(pinned ? 1 : 0);
  });
}

test('Zeugnisse: „Ganze Rubrik anhören” deschide singur fereastra mare a playerului (si nu, daca optiunea e oprita)', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.goto('/marturii');
  await page.getByTestId('listen-section').first().click();
  await expect(page.locator('[role="dialog"]').first()).toBeVisible();
  await page.unroute('**/rest/v1/site_content*');
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern', autoExpandPlayer: false });
  await page.goto('/marturii');
  await page.getByTestId('listen-section').first().click();
  await expect(page.locator('[data-tour="mini-player"]')).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

test('vizitator: la „Ganze Rubrik anhören” nu se aude nimic, apare mesajul de autentificare', async ({ page }) => {
  await setup(page, 'launcher', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.unroute('**/rest/v1/page_settings*');
  await page.route('**/rest/v1/page_settings*', (r) => r.fulfill({ json: [{ page_id: 'reels', enabled: true }, { page_id: 'guest_access', enabled: true }, { page_id: 'guest_read', enabled: false }] }));
  await page.goto('/marturii');
  await page.getByTestId('listen-section').first().click();
  await expect(page.getByRole('dialog', { name: /Autentifică-te ca să asculți/ })).toBeVisible();
  await expect(page.locator('[data-tour="mini-player"]')).toHaveCount(0);
});

test('player mic: dupa inchiderea ferestrei cu ✕, pagina ramane unde era (nu sare sus)', async ({ page }) => {
  await setup(page, 'classic', { miniPlayer: 'bar', miniPlayerSheet: 'modern' });
  await page.addInitScript((t) => localStorage.setItem('radikalAudioLast', JSON.stringify(t)), lastTrack);
  await page.goto('/blogs');
  await expect(page.locator('[data-tour="mini-player"]')).toBeVisible();
  // Pagina isi incarca listele dupa hidratare si isi reface continutul: asteptam sa se linisteasca, altfel elementul adaugat dispare.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.height = '4000px';
    (document.querySelector('main') ?? document.body).appendChild(d);
    window.scrollTo({ top: 900, behavior: 'instant' });
  });
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(500);
  await page.locator('[data-tour="mini-player"] button').first().click();
  await expect(page.locator('[role=dialog] button', { hasText: '✕' }).first()).toBeVisible();
  await page.locator('[role=dialog] button', { hasText: '✕' }).first().click();
  await page.waitForTimeout(1200);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(10);
});


