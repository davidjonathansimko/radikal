'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { useTheme } from '@/hooks/useTheme';
import { runLangFx } from '@/lib/glitchEffects';
import { createClient } from '@/lib/supabase';
import PostSearchSelect, { type PostOption } from './PostSearchSelect';
import {
  APP_LAYOUTS,
  BAR_BEHAVIORS,
  BAR_STYLES,
  DESKTOP_LAYOUTS,
  LANG_FX,
  LANG_ICONS,
  LIST_STYLES,
  MINI_PLAYERS,
  MINI_SHEETS,
  MINI_SHEET_FX,
  PLAY_BTNS,
  TEST_COVER_TEXTS,
  THEME_STYLES,
  THEME_FX,
  UI_DEFAULTS,
  UI_TOGGLES,
  fetchUiSettings,
  saveUiSettings,
  setUiPreview,
  type UiSettings,
} from '@/lib/uiSettings';
import { LAUNCHER_BG_KEYS, type LauncherBgKey } from '@/lib/launcherBg';
import { removeIfUnused } from '@/lib/storageCleanup';
import { HERO_VERSE_STYLES } from '@/lib/heroVerseStyles';
import LauncherBgPicker from './LauncherBgPicker';
import TestMusicAdmin from './TestMusicAdmin';
import VoiceFxAdmin from './VoiceFxAdmin';

const BG_PICKERS: { key: LauncherBgKey; title: string }[] = [
  { key: 'hero-dark', title: 'Launcher 04, tema întunecată' },
  { key: 'hero-light', title: 'Launcher 04, tema luminoasă' },
  { key: 'vertical-dark', title: 'Launcher 05, tema întunecată' },
  { key: 'vertical-light', title: 'Launcher 05, tema luminoasă' },
  { key: 'wallpaper-dark', title: 'Launcher 06, tema întunecată' },
  { key: 'wallpaper-light', title: 'Launcher 06, tema luminoasă' },
];

function Choice<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { id: T; title: string; text: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-2">
      {options.map((o) => (
        <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
          <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">{o.title}</span>
            <span className="block text-xs text-black/55 dark:text-white/55">{o.text}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

// Sectiune pliabila; mai multe pot fi deschise in acelasi timp (fiecare <details> e independent).
// Ce era deschis se tine minte: dupa ce te intorci in admin, sectiunile sunt unde le-ai lasat.
const OPEN_SECTS_KEY = 'radikalAdminOpenSects';
function readOpenSects(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(OPEN_SECTS_KEY) || '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}

function Sect({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(Boolean(readOpenSects()[title])), [title]);
  return (
    <details
      open={open}
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(now);
        try {
          localStorage.setItem(OPEN_SECTS_KEY, JSON.stringify({ ...readOpenSects(), [title]: now }));
        } catch {
          /* nu conteaza */
        }
      }}
      className="group rounded-xl border border-black/10 dark:border-white/15"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-semibold text-black dark:text-white [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <svg className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="px-3 pb-3">{children}</div>
    </details>
  );
}

export default function UiSettingsAdmin() {
  const { toggleTheme } = useTheme();
  const toggleRef = useRef(toggleTheme);
  toggleRef.current = toggleTheme;

  const [s, setS] = useState<UiSettings>(UI_DEFAULTS);
  const savedRef = useRef<UiSettings>(UI_DEFAULTS);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const demoBusy = useRef(false);
  const [posts, setPosts] = useState<PostOption[]>([]);
  // Adresele imaginilor proprii vazute in aceasta sesiune (incarcate sau luate din baza de date).
  const seenUrls = useRef<Set<string>>(new Set());
  const remember = (v: UiSettings) => LAUNCHER_BG_KEYS.forEach((k) => v.launcherCustom[k].url && seenUrls.current.add(v.launcherCustom[k].url));

  // Sterge din Storage imaginile care nu mai sunt folosite nicaieri (setari salvate, bloguri, marturii, reels, versete...).
  // `removeIfUnused` verifica tot: o imagine luata dintr-un blog sau dintr-un reel NU se sterge.
  const sweep = async (): Promise<number> => {
    const keep = new Set(LAUNCHER_BG_KEYS.map((k) => savedRef.current.launcherCustom[k].url).filter(Boolean));
    let removed = 0;
    for (const url of Array.from(seenUrls.current)) {
      if (keep.has(url)) continue;
      seenUrls.current.delete(url);
      if (await removeIfUnused(url)) removed++;
    }
    return removed;
  };
  const sweepRef = useRef(sweep);
  sweepRef.current = sweep;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await createClient().from('blog_posts').select('id, title').eq('published', true).order('created_at', { ascending: false }).limit(300);
      if (alive && data) setPosts((data as { id: string; title: string }[]).map((r) => ({ id: r.id, title: r.title })));
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void fetchUiSettings(true).then((v) => {
      if (!alive) return;
      savedRef.current = v;
      remember(v);
      setS(v);
    });
    // La iesirea din admin, ce nu a fost salvat dispare (si imaginile incarcate si nesalvate, daca nu le foloseste nimeni).
    return () => {
      alive = false;
      setUiPreview(null);
      void sweepRef.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = JSON.stringify(s) !== JSON.stringify(savedRef.current);

  // Orice schimbare se vede imediat (previzualizare); se pastreaza doar dupa „Salveaza".
  const update = (next: UiSettings, demo?: 'theme' | 'lang') => {
    setS(next);
    setMsg('');
    setUiPreview(next);
    remember(next);
    if (demo === 'lang') runLangFx(next.langFx);
    if (demo === 'theme' && !demoBusy.current) {
      // Tema se schimba o data ca sa vezi efectul, apoi revine singura.
      demoBusy.current = true;
      window.setTimeout(() => toggleRef.current(), 60);
      window.setTimeout(() => {
        toggleRef.current();
        window.setTimeout(() => {
          demoBusy.current = false;
        }, 1200);
      }, 2200);
    }
  };

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      await saveUiSettings(s);
      savedRef.current = s;
      const removed = await sweep();
      setMsg(removed > 0 ? `Salvat. ${removed} ${removed === 1 ? 'imagine veche, nefolosită,' : 'imagini vechi, nefolosite,'} ${removed === 1 ? 'a fost ștearsă' : 'au fost șterse'} din baza de date.` : 'Salvat.');
    } catch {
      setMsg('Nu am putut salva.');
    } finally {
      setBusy(false);
    }
  };

  const revert = () => {
    setS(savedRef.current);
    setUiPreview(null);
    setMsg('Revenit la setările salvate.');
    void sweep();
  };

  const saveBar = (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-black/10 bg-white p-2 dark:border-white/15 dark:bg-black">
      <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="btn-solid rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-black">
        Salvează
      </button>
      <button type="button" disabled={busy || !dirty} onClick={revert} className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black disabled:opacity-40 dark:border-white/20 dark:text-white">
        Renunță
      </button>
      <span className="text-xs text-black/60 dark:text-white/60" role="status">
        {msg || (dirty ? 'Previzualizare, nesalvată.' : '')}
      </span>
    </div>
  );

  const [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!msg.startsWith('Salvat')) return;
    setSavedFlash(true);
    const id = window.setTimeout(() => setSavedFlash(false), 2500);
    return () => window.clearTimeout(id);
  }, [msg]);

  // Bara de salvare plutitoare: apare cand ai schimbat ceva, oriunde ai fi in pagina, ca sa nu mai cauti butonul sus sau jos.
  const floatingSave =
    dirty || busy || savedFlash
      ? createPortal(
          <div
            className="force-white-text fixed inset-x-3 z-[320] mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-white/20 bg-neutral-900/95 p-2 shadow-2xl backdrop-blur"
            style={{ bottom: 'calc(var(--bar-space, 12px) + 12px)' }}
            role="region"
            aria-label="Salvare setări"
            data-testid="floating-save"
          >
            <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
              Salvează
            </button>
            <button type="button" disabled={busy || !dirty} onClick={revert} className="rounded-lg border border-white/25 px-3 py-2 text-sm disabled:opacity-40">
              Renunță
            </button>
            <span className="min-w-0 flex-1 truncate text-right text-xs opacity-80" role="status">
              {busy ? 'Se salvează…' : dirty ? 'Modificări nesalvate' : 'Salvat ✓'}
            </span>
          </div>,
          document.body,
        )
      : null;

  const restartTours = () => {
    if (dirty && !window.confirm('Ai modificări nesalvate; dacă pleci acum se pierd. Continui?')) return;
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('radikalTour:'))
        .forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem('radikalOnboardingDone');
    } catch {
      /* nu conteaza */
    }
    window.location.assign('/');
  };

  return (
    <div className="space-y-6">
      {floatingSave}
      <p className="rounded-lg border border-black/10 bg-black/[0.03] p-2.5 text-xs text-black/65 dark:border-white/15 dark:bg-white/[0.05] dark:text-white/65">
        Ce alegi se vede imediat, ca previzualizare. Rămâne doar dacă apeși <strong>Salvează</strong>; dacă ieși din admin fără să salvezi, revine la setările de dinainte. La temă și la limbă, efectul se arată o dată la alegere (tema se schimbă și revine singură).
      </p>

      {saveBar}

      <Sect title="Aspectul aplicației pe telefon: Clasic sau Launcher (stil Niagara)">
        <Choice name="app-layout" value={s.appLayout} options={APP_LAYOUTS} onChange={(v) => update({ ...s, appLayout: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se previzualizează imediat, pe un ecran de telefon (sub 1024 px lățime). Animația paginii principale se oprește din grupul „Launcher”, mai jos.</p>
      </Sect>

      <Sect title="Launcher 03: blogul mare din „Letzte Blogs”">
        <PostSearchSelect
          posts={posts}
          value={s.featuredBlogId}
          onChange={(id) => update({ ...s, featuredBlogId: id })}
          label="Blogul care apare mare, primul"
          emptyLabel="— Cel mai nou blog (automat) —"
          showTypeFilter={false}
        />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Blogul ales apare mereu primul, mare, sub rubricile din pagina principală; după el vin ultimele bloguri. Lași „automat” ca să apară mereu cel mai nou.</p>
      </Sect>

      <Sect title="Launcher 04, 05, 06: imaginea de fundal (separat pentru fiecare stil și temă)">
        <div className="space-y-2">
          {BG_PICKERS.map((p) => (
            <LauncherBgPicker
              key={p.key}
              title={p.title}
              value={s.launcherBgs[p.key]}
              custom={s.launcherCustom[p.key]}
              onChange={(n) => update({ ...s, launcherBgs: { ...s.launcherBgs, [p.key]: n }, launcherCustom: { ...s.launcherCustom, [p.key]: { ...s.launcherCustom[p.key], url: '' } } })}
              onCustom={(c) => update({ ...s, launcherCustom: { ...s.launcherCustom, [p.key]: c } })}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Pentru fiecare stil (04, 05, 06) și pentru tema întunecată și cea luminoasă poți încărca o imagine proprie (din telefon sau calculator), poți lua una deja urcată (bloguri, versete, reels) sau poți alege una din imaginile aplicației. „Auto” alege singur o imagine potrivită. Culoarea textului se detectează singură (o poți schimba). Se previzualizează imediat; apasă „Salvează”.</p>
      </Sect>

      <Sect title="Launcher 03 și 04 B: listele de sub rubrici (ultimele 6)">
        <p className="mb-2 text-xs text-black/55 dark:text-white/55">Se văd la Launcher 03 și la Launcher 04 B. Launcher 04 A rămâne doar cu rubricile, ca la început.</p>
        <div className="space-y-2">
          {([
            ['latestBlogs', 'Letzte Blogs', 'Primul blog apare mare, restul pe rânduri.'],
            ['latestTests', 'Letzte Zeugnisse', 'Ultimele 6 mărturii; dacă sunt mai puține, câte sunt.'],
            ['latestReels', 'Letzte Reels', 'Ultimele 6 reels; dacă sunt mai puține, câte sunt.'],
          ] as const).map(([key, title, text]) => (
            <label key={key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
              <input type="checkbox" checked={s[key]} onChange={(e) => update({ ...s, [key]: e.target.checked })} className="mt-1" />
              <span>
                <span className="block text-sm font-semibold text-black dark:text-white">Arată „{title}”</span>
                <span className="block text-xs text-black/55 dark:text-white/55">{text}</span>
              </span>
            </label>
          ))}
        </div>
      </Sect>

      <Sect title="Pagina principală Launcher: ce rubrici se văd în listă">
        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
            <input type="checkbox" checked={s.homeVerseItem} onChange={(e) => update({ ...s, homeVerseItem: e.target.checked })} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-black dark:text-white">Arată „Vers des Tages” în listă</span>
              <span className="block text-xs text-black/55 dark:text-white/55">Valabil pentru toate stilurile Launcher. Rubrica apare doar dacă pagina „Vers des Tages” e pornită din Setări → Pagini; în meniul complet („Mehr”) rămâne mereu.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
            <input type="checkbox" checked={s.homeContact} onChange={(e) => update({ ...s, homeContact: e.target.checked })} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-black dark:text-white">Arată „Kontakt” în listă</span>
              <span className="block text-xs text-black/55 dark:text-white/55">Oprit = lista e mai aerisită, iar Kontakt se găsește în „Mehr”, în meniul complet. Valabil pentru toate stilurile Launcher.</span>
            </span>
          </label>
        </div>
      </Sect>

      <Sect title="Launcher 04: fontul versetului de pe prima pagină">
        <div className="space-y-2">
          {HERO_VERSE_STYLES.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
              <input type="radio" name="hero-verse-style" checked={s.heroVerseStyle === o.id} onChange={() => update({ ...s, heroVerseStyle: o.id })} className="mt-1" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-black dark:text-white">{o.title}</span>
                <span className="block text-xs text-black/55 dark:text-white/55">{o.text}</span>
                <span className="mt-1.5 block text-black dark:text-white" style={{ ...o.css, fontSize: `${(1.15 * o.scale).toFixed(2)}rem` }}>
                  Mögen Barmherzigkeit, Friede und Liebe bei euch sein.
                </span>
              </span>
            </label>
          ))}
        </div>
      </Sect>

      <Sect title="Paginile Blogs și Zeugnisse: stilul listei (pe telefon), separat pentru fiecare">
        <p className="mb-1 text-sm font-semibold text-black dark:text-white">Blogs</p>
        <Choice name="list-style" value={s.listStyle} options={LIST_STYLES} onChange={(v) => update({ ...s, listStyle: v })} />
        <p className="mb-1 mt-4 text-sm font-semibold text-black dark:text-white">Zeugnisse</p>
        <Choice name="list-style-tests" value={s.listStyleTests} options={LIST_STYLES} onChange={(v) => update({ ...s, listStyleTests: v })} />
      </Sect>

      <Sect title="Aspectul pe desktop: Clasic sau Split-Screen Editorial">
        <Choice name="desktop-layout" value={s.desktopLayout} options={DESKTOP_LAYOUTS} onChange={(v) => update({ ...s, desktopLayout: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se previzualizează imediat pe un ecran de cel puțin 1024 px lățime. Panoul din stânga preia aspectul stilului Launcher ales pentru telefon.</p>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
          <input type="checkbox" checked={s.desktopImages} onChange={(e) => update({ ...s, desktopImages: e.target.checked })} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">Imagini de fundal pe desktop (panoul din stânga)</span>
            <span className="block text-xs text-black/55 dark:text-white/55">Oprit = panoul e doar în nuanțe de gri și negru, ca la Launcher 03, fără imagine, și în tema întunecată, și în cea luminoasă. Textul și meniul rămân la fel. Pe telefon nu se schimbă nimic.</span>
          </span>
        </label>
      </Sect>

      <Sect title="Player mic, Zeugnisse: coperta (imaginea capitolului / rubricii)">
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
          <input type="checkbox" checked={s.testCoverImage} onChange={(e) => update({ ...s, testCoverImage: e.target.checked })} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">Coperta ia imaginea capitolului, sau a rubricii dacă capitolul nu are</span>
            <span className="block text-xs text-black/55 dark:text-white/55">Imaginea se alege în Mărturii → Rubrici. Dacă nu există nicio imagine, rămâne câmpul negru cu „R.” sau cu cifra capitolului.</span>
          </span>
        </label>
        <p className="mb-1 mt-3 text-sm font-semibold text-black dark:text-white">Text peste imagine</p>
        <Choice name="test-cover-text" value={s.testCoverText} options={TEST_COVER_TEXTS} onChange={(v) => update({ ...s, testCoverText: v })} />
      </Sect>

      <Sect title="Muzică de fundal la Zeugnisse (melodie, volum, unde se aude)">
        <TestMusicAdmin value={s.testMusic} onChange={(testMusic) => update({ ...s, testMusic })} />
      </Sect>

      <Sect title="Cum se aude vocea (natural, telefon, interfon, radio, sală)">
        <VoiceFxAdmin value={s.voiceFx} onChange={(voiceFx) => update({ ...s, voiceFx })} />
      </Sect>

      <Sect title="Pagina „Despre”: povestea sau un text scurt (butonul „Discover RADIKAL”)">
        <Choice
          name="about-mode"
          value={s.aboutMode}
          options={[
            { id: 'story', title: 'Povestea cinematografică (ca până acum)', text: 'Butonul pornește povestea „Entdecke radikal”, cu muzică și text care apare pe rând.' },
            { id: 'short', title: 'Text scurt, liniștit, scris de tine', text: 'Butonul deschide un ecran negru cu textul de mai jos, apărând rând cu rând, fără sunet. Se închide cu ✕ sau cu butonul „înapoi”.' },
          ]}
          onChange={(v) => update({ ...s, aboutMode: v })}
        />
        {s.aboutMode === 'short' && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-black/55 dark:text-white/55">Primul paragraf apare mare, ca titlu; paragrafele se despart printr-un rând gol. Textele de pornire sunt un exemplu: schimbă-le după cum vrei.</p>
            {(['de', 'en', 'ro', 'ru'] as const).map((l) => (
              <label key={l} className="block text-xs font-semibold uppercase tracking-wide text-black/60 dark:text-white/60">
                {l}
                <textarea
                  value={s.aboutShort[l]}
                  onChange={(e) => update({ ...s, aboutShort: { ...s.aboutShort, [l]: e.target.value } })}
                  rows={6}
                  maxLength={2500}
                  className="mt-1 block w-full rounded-lg border border-black/15 bg-white p-2 text-sm font-normal normal-case tracking-normal text-black dark:border-white/20 dark:bg-black dark:text-white"
                />
              </label>
            ))}
          </div>
        )}
      </Sect>

      <Sect title="Tutoriale: repornește-le pe acest dispozitiv">
        <p className="text-xs text-black/55 dark:text-white/55">
          Șterge din acest telefon / browser faptul că ai văzut tutorialele (pagina principală, Blogs, Zeugnisse, articol, Reels, ecranul de bun venit). Apoi te duce pe pagina principală și ele pornesc din nou, pe setările de acum. Salvează întâi ce ai schimbat aici, altfel modificările nesalvate se pierd la ieșirea din admin.
        </p>
        <button type="button" onClick={restartTours} className="mt-2 rounded-lg border border-black/15 px-3 py-2 text-sm font-semibold text-black dark:border-white/20 dark:text-white">
          Repornește toate tutorialele
        </button>
      </Sect>

      <Sect title="Bara de jos: pictograma limbii (steag sau monocrom)">
        <Choice name="lang-icon" value={s.langIcon} options={LANG_ICONS} onChange={(v) => update({ ...s, langIcon: v })} />
      </Sect>

      <Sect title="Player mic: butonul Play (plin sau transparent)">
        <Choice name="play-btn" value={s.playBtn} options={PLAY_BTNS} onChange={(v) => update({ ...s, playBtn: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se vede doar cât timp se ascultă ceva și playerul mic nu e dezactivat.</p>
      </Sect>

      <Sect title="Tema aplicației: stil de culoare (hârtie, noapte albastră, sticlă...)">
        <Choice name="theme-style" value={s.themeStyle} options={THEME_STYLES} onChange={(v) => update({ ...s, themeStyle: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se aplică în toată aplicația și se previzualizează imediat. Fiecare stil are varianta întunecată și cea luminoasă; butonul Temă din bară comută între ele. Culoarea de sus (ceas, baterie) urmează stilul; bara de jos a telefonului și-o alege sistemul.</p>
      </Sect>

      <Sect title="Bara de jos (telefon): comportament la derulare">
        <Choice name="bar-behavior" value={s.barBehavior} options={BAR_BEHAVIORS} onChange={(v) => update({ ...s, barBehavior: v })} />
      </Sect>

      <Sect title="Bara de jos: cum arată">
        <Choice name="bar-style" value={s.barStyle} options={BAR_STYLES} onChange={(v) => update({ ...s, barStyle: v })} />
      </Sect>

      <Sect title="Bara de jos: iconițe">
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
          <input type="checkbox" checked={s.barAnimated} onChange={(e) => update({ ...s, barAnimated: e.target.checked })} className="mt-1" />
          <span>
            <span className="block text-sm font-semibold text-black dark:text-white">Iconițe animate</span>
            <span className="block text-xs text-black/55 dark:text-white/55">Bifat = soarele se învârte, luna se leagănă, steagul flutură, inima bate. Nebifat = iconițe statice (implicit).</span>
          </span>
        </label>
      </Sect>

      <Sect title="Schimbarea temei (luminos / întunecat)">
        <Choice name="theme-fx" value={s.themeFx} options={THEME_FX} onChange={(v) => update({ ...s, themeFx: v }, 'theme')} />
      </Sect>

      <Sect title="Schimbarea limbii">
        <Choice name="lang-fx" value={s.langFx} options={LANG_FX} onChange={(v) => update({ ...s, langFx: v }, 'lang')} />
      </Sect>

      <Sect title="Player mic (rămâne pe ecran când schimbi pagina)">
        <Choice name="mini-player" value={s.miniPlayer} options={MINI_PLAYERS} onChange={(v) => update({ ...s, miniPlayer: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se ascunde odată cu bara de jos, după comportamentul ales mai sus. Se vede doar cât timp se ascultă ceva.</p>
      </Sect>

      <Sect title="Player mic: fereastra care se deschide la atingere">
        <Choice name="mini-sheet" value={s.miniPlayerSheet} options={MINI_SHEETS} onChange={(v) => update({ ...s, miniPlayerSheet: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Clasic = cum era. Se vede doar dacă playerul mic nu e dezactivat; atinge playerul pentru a-l încerca.</p>
      </Sect>

      <Sect title="Player mic: efectul la deschiderea ferestrei">
        <Choice name="mini-sheet-fx" value={s.miniSheetFx} options={MINI_SHEET_FX} onChange={(v) => update({ ...s, miniSheetFx: v })} />
        <p className="mt-2 text-xs text-black/55 dark:text-white/55">Se vede când atingi playerul mic; schimbarea se previzualizează imediat.</p>
      </Sect>

      {Array.from(new Set(UI_TOGGLES.map((t) => t.group))).map((group) => (
        <Sect key={group} title={group}>
          <div className="space-y-2">
            {UI_TOGGLES.filter((t) => t.group === group).map((t) => (
              <label key={t.key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 p-2.5 dark:border-white/15">
                <input type="checkbox" checked={s[t.key]} onChange={(e) => update({ ...s, [t.key]: e.target.checked })} className="mt-1" />
                <span>
                  <span className="block text-sm font-semibold text-black dark:text-white">{t.title}</span>
                  <span className="block text-xs text-black/55 dark:text-white/55">{t.text}</span>
                </span>
              </label>
            ))}
          </div>
        </Sect>
      ))}

      {saveBar}
    </div>
  );
}
