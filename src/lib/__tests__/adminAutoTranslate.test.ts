import {
  BATCH_MAX_TEXTS,
  MAX_TEXT_LEN,
  createAdminTranslator,
  isAttrExcluded,
  isTextExcluded,
  shouldTranslateText,
} from '@/lib/adminAutoTranslate';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function mockBatch() {
  return jest.fn(async (texts: string[], target: string, _source?: string) => texts.map((t) => `[${target}] ${t}`));
}

function mount(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

describe('shouldTranslateText', () => {
  it('accepta text normal de interfata', () => {
    expect(shouldTranslateText('Salvează modificările')).toBe(true);
    expect(shouldTranslateText('  Ștergi articolul?  ')).toBe(true);
    expect(shouldTranslateText('Speichern')).toBe(true);
  });

  it('sare peste numere, simboluri, texte prea scurte sau prea lungi', () => {
    ['', '   ', '123', '12.03.2025', '→', '❤️ 12', 'a', '5 %', '—'].forEach((s) => expect(shouldTranslateText(s)).toBe(false));
    expect(shouldTranslateText('x'.repeat(MAX_TEXT_LEN + 1))).toBe(false);
    expect(shouldTranslateText('Aa ' + 'x'.repeat(MAX_TEXT_LEN - 4))).toBe(true);
  });

  it('sare peste url-uri, emailuri, cod si identificatori', () => {
    [
      'https://radikal.ro/admin',
      'www.radikal.ro',
      'Trimis la ion@exemplu.ro',
      'user_name_value',
      'onClick',
      'blog.title',
      'logo-final.png',
      '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
      '<div class="x">',
      '{"a": 1}',
      'a => b',
    ].forEach((s) => expect(shouldTranslateText(s)).toBe(false));
  });
});

describe('excluderi', () => {
  it('nu traduce text din data-no-translate, textarea, input, pre, code, contenteditable', () => {
    const root = mount(`
      <div data-no-translate><p id="a">Titlu scris de utilizator</p></div>
      <textarea id="b">Continut</textarea>
      <pre><span id="c">Linie de cod</span></pre>
      <code id="d">cod inline</code>
      <div contenteditable="true"><b id="e">Editor viu</b></div>
      <div contenteditable="false"><b id="g">Eticheta fixa</b></div>
      <p id="f">Buton normal</p>`);
    const q = (id: string) => root.querySelector('#' + id) as Element;
    ['a', 'b', 'c', 'd', 'e'].forEach((id) => expect(isTextExcluded(q(id))).toBe(true));
    expect(isTextExcluded(q('f'))).toBe(false);
    expect(isTextExcluded(q('g'))).toBe(false);
  });

  it('la atribute permite placeholder pe input/textarea, dar nu in data-no-translate', () => {
    const root = mount(`<input id="i" placeholder="Caută"/><div data-no-translate><input id="j" placeholder="Nume"/></div>`);
    expect(isAttrExcluded(root.querySelector('#i'))).toBe(false);
    expect(isAttrExcluded(root.querySelector('#j'))).toBe(true);
  });
});

describe('createAdminTranslator', () => {
  const html = `
    <h1 id="h">Setări generale</h1>
    <button id="btn" title="Salvează acum" aria-label="Salvează">  Salvează  </button>
    <input id="inp" placeholder="Caută în articole" value="Valoare utilizator"/>
    <img id="img" alt="Imagine de fundal" src="x.png"/>
    <p id="user" data-no-translate>Titlu al utilizatorului</p>
    <textarea id="ta" placeholder="Scrie aici textul">Continut lung</textarea>
    <span id="num">1234</span>`;

  it('pentru ro nu face nimic: nici observer, nici cereri', async () => {
    const spy = jest.spyOn(window, 'MutationObserver');
    const root = mount(html);
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('ro');
    await t.flush();
    expect(spy).not.toHaveBeenCalled();
    expect(batch).not.toHaveBeenCalled();
    expect(root.querySelector('#h')?.textContent).toBe('Setări generale');
    t.dispose();
  });

  it('traduce pe loc, pastreaza nodurile si spatiile, lasa excluderile neatinse', async () => {
    const root = mount(html);
    const h = root.querySelector('#h') as HTMLElement;
    const textNode = h.firstChild as Text;
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('de');
    await t.flush();

    expect(h.firstChild).toBe(textNode);
    expect(textNode.nodeValue).toBe('[de] Setări generale');
    expect((root.querySelector('#btn') as HTMLElement).firstChild?.nodeValue).toBe('  [de] Salvează  ');
    expect(root.querySelector('#btn')?.getAttribute('title')).toBe('[de] Salvează acum');
    expect(root.querySelector('#btn')?.getAttribute('aria-label')).toBe('[de] Salvează');
    expect(root.querySelector('#inp')?.getAttribute('placeholder')).toBe('[de] Caută în articole');
    expect((root.querySelector('#inp') as HTMLInputElement).value).toBe('Valoare utilizator');
    expect(root.querySelector('#img')?.getAttribute('alt')).toBe('[de] Imagine de fundal');
    expect(root.querySelector('#user')?.textContent).toBe('Titlu al utilizatorului');
    expect(root.querySelector('#ta')?.textContent).toBe('Continut lung');
    expect(root.querySelector('#num')?.textContent).toBe('1234');

    const sent = batch.mock.calls.flatMap((c) => c[0]);
    expect(sent).not.toContain('Titlu al utilizatorului');
    expect(sent).not.toContain('Continut lung');
    expect(sent).not.toContain('Valoare utilizator');
    expect(batch.mock.calls[0][1]).toBe('de');
    expect(batch.mock.calls[0][2]).toBe('ro');
    t.dispose();
  });

  it('revenirea la ro restaureaza toate originalele', async () => {
    const root = mount(html);
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('en');
    await t.flush();
    expect(root.querySelector('#h')?.textContent).toBe('[en] Setări generale');
    t.setLang('ro');
    expect(root.querySelector('#h')?.textContent).toBe('Setări generale');
    expect((root.querySelector('#btn') as HTMLElement).firstChild?.nodeValue).toBe('  Salvează  ');
    expect(root.querySelector('#btn')?.getAttribute('title')).toBe('Salvează acum');
    expect(root.querySelector('#inp')?.getAttribute('placeholder')).toBe('Caută în articole');
    t.dispose();
  });

  it('cache: acelasi text nu se cere a doua oara, nici pe noduri noi', async () => {
    const root = mount('<p id="a">Șterge articolul</p>');
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('de');
    await t.flush();
    expect(batch).toHaveBeenCalledTimes(1);

    const p = document.createElement('p');
    p.textContent = 'Șterge articolul';
    root.appendChild(p);
    await tick();
    await t.flush();
    expect(p.textContent).toBe('[de] Șterge articolul');
    expect(batch).toHaveBeenCalledTimes(1);

    await t.flush();
    expect(batch).toHaveBeenCalledTimes(1);
    t.dispose();
  });

  it('cache persistat: o noua sesiune nu mai cere textele deja traduse', async () => {
    const store: { [k: string]: string } = {};
    const storage = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => { store[k] = v; },
    } as unknown as Storage;

    const root = mount('<p>Închide fereastra</p>');
    const b1 = mockBatch();
    const t1 = createAdminTranslator({ root, translateBatch: b1, storage, debounceMs: 0 });
    t1.setLang('ru');
    await t1.flush();
    expect(b1).toHaveBeenCalledTimes(1);
    await new Promise<void>((r) => setTimeout(r, 650));
    t1.dispose();

    const root2 = mount('<p>Închide fereastra</p>');
    const b2 = mockBatch();
    const t2 = createAdminTranslator({ root: root2, translateBatch: b2, storage, debounceMs: 0 });
    t2.setLang('ru');
    await t2.flush();
    expect(root2.textContent).toBe('[ru] Închide fereastra');
    expect(b2).not.toHaveBeenCalled();
    t2.dispose();
  });

  it('re-traduce un nod rescris de React cu text nou si nu reactioneaza la scrierile proprii', async () => {
    const root = mount('<p id="a">Se încarcă datele</p>');
    const node = root.querySelector('#a')!.firstChild as Text;
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('de');
    await t.flush();
    expect(batch).toHaveBeenCalledTimes(1);

    node.nodeValue = 'Datele au fost salvate';
    await tick();
    await t.flush();
    expect(node.nodeValue).toBe('[de] Datele au fost salvate');
    expect(batch).toHaveBeenCalledTimes(2);

    t.setLang('ro');
    expect(node.nodeValue).toBe('Datele au fost salvate');
    t.dispose();
  });

  it('imparte in loturi de cel mult BATCH_MAX_TEXTS texte', async () => {
    const items = Array.from({ length: 95 }, (_, i) => `<li>Element numărul ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}x</li>`).join('');
    const root = mount(`<ul>${items}</ul>`);
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('en');
    await t.flush();
    const sizes = batch.mock.calls.map((c) => c[0].length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(95);
    sizes.forEach((s) => expect(s).toBeLessThanOrEqual(BATCH_MAX_TEXTS));
    t.dispose();
  });

  it('o eroare tacuta (lot returnat identic) lasa textul original si nu se reia imediat', async () => {
    const root = mount('<p>Primul text lung</p><p>Al doilea text lung</p><p>Al treilea text lung</p>');
    const batch = jest.fn(async (texts: string[]) => texts);
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0 });
    t.setLang('de');
    await t.flush();
    await t.flush();
    expect(batch).toHaveBeenCalledTimes(1);
    expect(root.textContent).toBe('Primul text lungAl doilea text lungAl treilea text lung');
    t.dispose();
  });

  it('bugetul de caractere opreste cererile', async () => {
    const root = mount('<p>Text care depaseste bugetul</p>');
    const batch = mockBatch();
    const t = createAdminTranslator({ root, translateBatch: batch, storage: null, debounceMs: 0, charBudget: 5 });
    t.setLang('de');
    await t.flush();
    expect(batch).not.toHaveBeenCalled();
    expect(root.textContent).toBe('Text care depaseste bugetul');
    t.dispose();
  });
});
