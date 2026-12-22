'use client';

// Setari de aspect alese din admin (tabelul `site_content`, cheia `ui_settings`):
// comportamentul si stilul barii de jos, efectul schimbarii temei si al limbii, iconite animate sau statice.

import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { LAUNCHER_BG_COUNT, LAUNCHER_BG_DEFAULTS, LAUNCHER_BG_KEYS, LAUNCHER_CUSTOM_DEFAULTS, type LauncherBgs, type LauncherCustoms } from '@/lib/launcherBg';
import { HERO_VERSE_STYLES, type HeroVerseStyle } from '@/lib/heroVerseStyles';
import { DEFAULT_IMAGE_EFFECTS, type ImageEffectSettings } from '@/components/ImageEffectLayers';

/** Stilul de culoare al intregii aplicatii (fiecare are varianta intunecata si cea luminoasa). */
export type ThemeStyle = 'classic' | 'paper' | 'midnight' | 'forest' | 'stone' | 'glass' | 'ocean' | 'lavender' | 'sand' | 'rose' | 'graphite' | 'ember' | 'cream';

export type BarBehavior = 'always' | 'slide' | 'idle' | 'shrink' | 'fade' | 'articles';
export type BarStyle = 'pill' | 'pillglass' | 'edge' | 'edgeglass' | 'glass' | 'floatbar' | 'invert' | 'minimal' | 'dock' | 'dockglass' | 'bubble' | 'outline' | 'night' | 'paper' | 'island' | 'ribbon';
export type ThemeFx = 'fade' | 'circle' | 'iris' | 'wipe' | 'wipeR' | 'curtain' | 'rise' | 'split' | 'vsplit' | 'diagonal' | 'slide' | 'shake' | 'dissolve' | 'zoom' | 'flash';
export type LangFx = 'shake' | 'fade' | 'blur' | 'rise' | 'none';
export type MiniPlayerStyle = 'off' | 'bar' | 'pill' | 'card' | 'glass' | 'minimal' | 'line' | 'island' | 'equalizer' | 'outline' | 'tab' | 'ticket' | 'ticketglass' | 'disc';
/** Fereastra care se deschide la atingerea playerului mic. */
export type MiniSheetStyle = 'classic' | 'clear00' | 'clear' | 'deck' | 'deck2' | 'aura' | 'aura2' | 'aura3' | 'auradeck' | 'auradeck2' | 'thumb' | 'modern' | 'cover' | 'compact' | 'vinyl' | 'poster' | 'quiet' | 'split' | 'glass' | 'paper' | 'frost' | 'mist' | 'pearl' | 'smoke';
/** Efectul cu care se deschide fereastra playerului mic. */
export type MiniSheetFx = 'none' | 'rise' | 'fade' | 'zoom' | 'blur' | 'spring' | 'curtain';

/** Functii care se pornesc sau se opresc din admin; oprit = exact ca inainte. */
export type UiToggleKey = 'queue' | 'resumePos' | 'sleepTimer' | 'offlineAudio' | 'hideInlinePlayer' | 'todayStreak' | 'todayListen' | 'searchSuggest' | 'seriesProgress' | 'calmEffects' | 'launcherInstant' | 'continueCard' | 'playbackSpeed' | 'searchPlay' | 'chapterProgress' | 'bookmarks' | 'screenGuard' | 'screenWatermark' | 'autoExpandPlayer' | 'keepScreenOn' | 'lockedGap' | 'swipeHaptics';

/** Pagina „Despre": povestea cinematografica de pana acum (`story`) sau un text scurt, linistit, scris de tine in admin (`short`). */
export type AboutMode = 'story' | 'short';
export type AboutShort = Record<'de' | 'en' | 'ro' | 'ru', string>;

export const ABOUT_SHORT_DEFAULTS: AboutShort = {
  de: 'RADIKAL. ist ein ruhiger Ort für Menschen, die Gott ernst nehmen.\n\nHier findest du Gedanken zum Glauben, Zeugnisse von Menschen, die Gott erlebt haben, die tägliche Andacht und das Wort für den Tag – zum Lesen und zum Hören.\n\nOhne Lärm, ohne Werbung. Nimm dir einen Moment und geh den Weg weiter.',
  en: 'RADIKAL. is a quiet place for people who take God seriously.\n\nHere you will find thoughts on faith, testimonies of people who have experienced God, the daily devotion and the word for the day – to read and to listen to.\n\nNo noise, no ads. Take a moment and keep walking the way.',
  ro: 'RADIKAL. este un loc liniștit pentru oamenii care îl iau pe Dumnezeu în serios.\n\nAici găsești gânduri despre credință, mărturii ale oamenilor care L-au trăit pe Dumnezeu, devoțiunea zilnică și cuvântul zilei – de citit și de ascultat.\n\nFără zgomot, fără reclame. Oprește-te o clipă și mergi mai departe pe cale.',
  ru: 'RADIKAL. — тихое место для тех, кто относится к Богу всерьёз.\n\nЗдесь вы найдёте размышления о вере, свидетельства людей, встретивших Бога, ежедневное размышление и слово дня — для чтения и слушания.\n\nБез шума и рекламы. Остановитесь на миг и идите дальше по пути.',
};

/** Cum arata aplicatia pe telefon: `classic`, `launcher` .. `launcher9` (vezi APP_LAYOUTS pentru ce face fiecare). */
export type AppLayout = 'classic' | 'launcher' | 'launcher2' | 'launcher3' | 'launcher4' | 'launcher4b' | 'launcher5' | 'launcher6' | 'launcher7' | 'launcher8' | 'launcher9';

export const LAUNCHER_LAYOUTS: AppLayout[] = ['launcher', 'launcher2', 'launcher3', 'launcher4', 'launcher4b', 'launcher5', 'launcher6', 'launcher7', 'launcher8', 'launcher9'];
export const isLauncherLayout = (l: AppLayout | undefined): boolean => LAUNCHER_LAYOUTS.includes(l as AppLayout);

/** Aspectul pe desktop (de la 1024 px): `classic` = ca pana acum, `split` = panou fix in stanga + spatiu de lectura. */
export type DesktopLayout = 'classic' | 'split';
/** Pictograma limbii din bara de jos: steag colorat, glob cu contur sau codul limbii („DE"). */
export type LangIcon = 'flag' | 'globe' | 'code';
/** Paginile Blogs si Zeugnisse pe telefon: `auto` = in stilul Launcher doar daca e ales un Launcher; `launcher` = mereu lista curata (stil Spotify / Niagara); `classic` = lista de pana acum. */
export type ListStyle = 'auto' | 'launcher' | 'classic';
/** Butonul Play al playerului mic: alb/negru plin sau transparent (sticla). */
export type PlayBtn = 'solid' | 'glass';
/** Pe coperta playerului, pentru Zeugnisse: nimic, cifra romana, „KAPITEL 1 / 05" sau si numele rubricii deasupra. */
export type TestCoverText = 'roman' | 'chapter' | 'chapterRubric' | 'numeral' | 'poster' | 'none';

/** Muzica de fundal care se aude sub vocea din Zeugnisse (alegi melodia, volumul si unde se aude). */
export interface TestMusic {
  enabled: boolean;
  /** Adresa melodiei (incarcata sau luata de la Reels). */
  url: string;
  /** 0-100. */
  volume: number;
  /** `all` = la toate marturiile; `selected` = doar la rubricile / capitolele / marturiile alese. */
  scope: 'all' | 'selected';
  sectionIds: string[];
  slugs: string[];
  /** Porneste si se stinge lin. */
  fade: boolean;
  /** true = melodia reincepe la fiecare marturie; false = curge neintrerupt prin toata lista. */
  restart: boolean;
}

export const TEST_MUSIC_DEFAULTS: TestMusic = { enabled: false, url: '', volume: 15, scope: 'all', sectionIds: [], slugs: [], fade: true, restart: false };

/** Cum se aude vocea: natural sau cu un „filtru" (telefon, interfon, radio vechi, sala). */
export type VoiceFxMode = 'off' | 'phone' | 'intercom' | 'radio' | 'hall';
export interface VoiceFx {
  mode: VoiceFxMode;
  /** `all` = la tot ce se aude in player; `selected` = doar unde bifezi mai jos. */
  scope: 'all' | 'selected';
  /** `selected`: toate blogurile (in afara de serii) / toate marturiile. */
  blogs: boolean;
  testimonies: boolean;
  /** `selected`: seriile de bloguri alese (id) si rubricile / capitolele de marturii alese (id). */
  seriesIds: string[];
  sectionIds: string[];
}
export const VOICE_FX_DEFAULTS: VoiceFx = { mode: 'off', scope: 'all', blogs: true, testimonies: true, seriesIds: [], sectionIds: [] };
export const VOICE_FX_MODES: { id: VoiceFxMode; title: string; text: string }[] = [
  { id: 'off', title: 'Natural (fără efect)', text: 'Vocea se aude exact cum a fost generată.' },
  { id: 'phone', title: 'Telefon · 8 kHz / 8 biți', text: 'Ca la un apel telefonic: doar frecvențele de la 300 la 3400 Hz și sunet „în trepte” de 8 biți. Cel mai apropiat de sunetul care s-a auzit din greșeală.' },
  { id: 'intercom', title: 'Interfon / portavon', text: 'Mai îngust și „nazal”, cu puțină distorsiune: vocea de la poartă sau din stație.' },
  { id: 'radio', title: 'Radio vechi', text: 'Cald și puțin înăbușit, ca de la un aparat de radio de altădată (cu puțină saturație).' },
  { id: 'hall', title: 'Sală / biserică (ecou)', text: 'Vocea rămâne clară, dar se aude într-o sală mare, cu un ecou discret.' },
];

function normalizeVoiceFx(v: unknown): VoiceFx {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<VoiceFx>;
  const strings = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string').slice(0, 2000) : []);
  return {
    mode: VOICE_FX_MODES.some((m) => m.id === o.mode) ? (o.mode as VoiceFxMode) : 'off',
    scope: o.scope === 'selected' ? 'selected' : 'all',
    blogs: o.blogs !== false,
    testimonies: o.testimonies !== false,
    seriesIds: strings(o.seriesIds),
    sectionIds: strings(o.sectionIds),
  };
}

function normalizeAboutShort(v: unknown): AboutShort {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<AboutShort>;
  const pick = (l: keyof AboutShort) => (typeof o[l] === 'string' && o[l]!.trim() ? o[l]!.slice(0, 2500) : ABOUT_SHORT_DEFAULTS[l]);
  return { de: pick('de'), en: pick('en'), ro: pick('ro'), ru: pick('ru') };
}

function normalizeMusic(v: unknown): TestMusic {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<TestMusic>;
  const strings = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string').slice(0, 2000) : []);
  const vol = Number(o.volume);
  return {
    enabled: o.enabled === true,
    url: typeof o.url === 'string' ? o.url : '',
    volume: Number.isFinite(vol) ? Math.min(100, Math.max(0, Math.round(vol))) : TEST_MUSIC_DEFAULTS.volume,
    scope: o.scope === 'selected' ? 'selected' : 'all',
    sectionIds: strings(o.sectionIds),
    slugs: strings(o.slugs),
    fade: o.fade !== false,
    restart: o.restart === true,
  };
}

export interface UiSettings extends Record<UiToggleKey, boolean> {
  appLayout: AppLayout;
  desktopLayout: DesktopLayout;
  langIcon: LangIcon;
  listStyle: ListStyle;
  /** Stilul listei pentru Zeugnisse (separat de Blogs). */
  listStyleTests: ListStyle;
  /** Launcher 04: fontul versetului de pe prima pagina. */
  heroVerseStyle: HeroVerseStyle;
  playBtn: PlayBtn;
  /** Desktop 02: imaginea de fundal a panoului din stanga (false = doar nuanta de negru, ca la Launcher 03). */
  desktopImages: boolean;
  /** Playerul mic, Zeugnisse: coperta ia imaginea capitolului / rubricii (daca exista). */
  testCoverImage: boolean;
  testCoverText: TestCoverText;
  testMusic: TestMusic;
  voiceFx: VoiceFx;
  aboutMode: AboutMode;
  aboutShort: AboutShort;
  /** Pagina principala in stil Launcher: arata „Vers des Tages" in lista rubricilor. */
  homeVerseItem: boolean;
  /** Pagina principala in stil Launcher: arata „Kontakt" in lista rubricilor (ramane mereu in „Mehr"). */
  homeContact: boolean;
  /** Blogul mare din „Letzte Blogs" (Launcher 03); gol = cel mai nou. */
  featuredBlogId: string;
  /** Imaginea de fundal a stilurilor Launcher 04-06, separat pentru tema intunecata si cea luminoasa: 1-29 (din public), 0 = automat. */
  launcherBgs: LauncherBgs;
  /** Imagine proprie (incarcata sau luata din baza de date) pentru Launcher 04-06, pe tema; are prioritate fata de `launcherBgs`. */
  launcherCustom: LauncherCustoms;
  /** Launcher 03: listele de sub rubrici (ultimele 6 din fiecare). */
  latestBlogs: boolean;
  latestTests: boolean;
  latestReels: boolean;
  themeStyle: ThemeStyle;
  barBehavior: BarBehavior;
  barStyle: BarStyle;
  themeFx: ThemeFx;
  langFx: LangFx;
  /** Iconitele din bara de jos se misca (soare care se invarte, steag care flutura...). */
  barAnimated: boolean;
  /** Playerul mic care ramane pe ecran la schimbarea paginii (`off` = dezactivat). */
  miniPlayer: MiniPlayerStyle;
  miniPlayerSheet: MiniSheetStyle;
  miniSheetFx: MiniSheetFx;
}

export const UI_SETTINGS_KEY = 'ui_settings';
export const UI_DEFAULTS: UiSettings = {
  appLayout: 'classic',
  desktopLayout: 'classic',
  langIcon: 'flag',
  listStyle: 'auto',
  listStyleTests: 'auto',
  heroVerseStyle: 'elegant',
  playBtn: 'solid',
  desktopImages: false,
  testCoverImage: true,
  testCoverText: 'roman',
  testMusic: TEST_MUSIC_DEFAULTS,
  voiceFx: VOICE_FX_DEFAULTS,
  aboutMode: 'story',
  aboutShort: ABOUT_SHORT_DEFAULTS,
  homeVerseItem: true,
  homeContact: false,
  featuredBlogId: '',
  launcherBgs: LAUNCHER_BG_DEFAULTS,
  launcherCustom: LAUNCHER_CUSTOM_DEFAULTS,
  latestBlogs: true,
  latestTests: true,
  latestReels: false,
  themeStyle: 'classic',
  barBehavior: 'always',
  barStyle: 'pill',
  themeFx: 'fade',
  langFx: 'shake',
  barAnimated: false,
  miniPlayer: 'off',
  miniPlayerSheet: 'classic',
  miniSheetFx: 'none',
  queue: false,
  resumePos: false,
  sleepTimer: false,
  offlineAudio: false,
  hideInlinePlayer: false,
  todayStreak: false,
  todayListen: false,
  searchSuggest: false,
  seriesProgress: false,
  calmEffects: false,
  launcherInstant: false,
  continueCard: false,
  playbackSpeed: false,
  searchPlay: false,
  chapterProgress: false,
  bookmarks: false,
  screenGuard: true,
  screenWatermark: false,
  autoExpandPlayer: true,
  keepScreenOn: true,
  lockedGap: false,
  swipeHaptics: true,
};

export const APP_LAYOUTS: { id: AppLayout; title: string; text: string }[] = [
  { id: 'classic', title: 'Clasic (ca până acum)', text: 'Aplicația arată ca până acum, pe telefon și pe desktop: pagina principală cu secțiuni, bara de sus peste tot, Blogs și Zeugnisse ca până acum.' },
  {
    id: 'launcher',
    title: 'Launcher 01 (stil Niagara), doar pe telefon',
    text: 'Pagina principală fără bara de sus: versetul zilei mare, sus, și lista rubricilor dedesubt (se derulează dacă nu încape). Blogs și Zeugnisse: listă curată, cu alfabetul „val” în dreapta, ca să sari la litera dorită. Celelalte pagini și bara de jos rămân la fel.',
  },
  {
    id: 'launcher2',
    title: 'Launcher 02 (versetul compact), doar pe telefon',
    text: 'Ca Launcher 01, dar versetul e mai mic și mai scund, ca toate rubricile (inclusiv „Mehr”) să se vadă chiar și cu playerul mic și bara de jos deschise. Pagina principală nu se derulează dacă totul încape; un verset foarte lung se prescurtează și se desface la atingere.',
  },
  {
    id: 'launcher3',
    title: 'Launcher 03 (panou gri + ultimele bloguri), doar pe telefon',
    text: 'Ca Launcher 02 (verset compact), dar cu gradient gri pe fundal, fără chenar, vizibil și pe tema luminoasă (gri deschis pe alb). Pagina principală se derulează: dedesubt apar ultimele bloguri (primul mare, restul pe rânduri), care se arată lin. Blogul mare îl alegi tu, din grupul „Launcher”.',
  },
  {
    id: 'launcher4',
    title: 'Launcher 04 A (imagine pe tot ecranul, ca până acum), doar pe telefon',
    text: 'Primul ecran e o imagine mare (alta pe tema luminoasă, alegi tu care), cu „Vers des Tages”, referința mare și versetul scris elegant pe ea, iar jos „Mehr entdecken”. Derulezi în jos: imaginea se topește lin ca ceața, titlul se micșorează și se rotește pe marginea dreaptă, iar dedesubt sunt doar rubricile (fără liste cu ultimele bloguri).',
  },
  {
    id: 'launcher4b',
    title: 'Launcher 04 B (ca 04 A, cu „Letzte Blogs” și „Letzte Zeugnisse”), doar pe telefon',
    text: 'La fel ca Launcher 04 A, dar dedesubt, după rubrici, apar ultimele 6 bloguri (primul mare), ultimele mărturii și, dacă vrei, ultimele reels. Ce liste se văd alegi tu mai jos, din grupul „Listele de sub rubrici”.',
  },
  {
    id: 'launcher5',
    title: 'Launcher 05 (text vertical), doar pe telefon',
    text: 'Imagine pe tot ecranul (alegi tu imaginea, separat pentru tema întunecată și cea luminoasă), cu referința scrisă mare, pe verticală, în dreapta, iar în stânga „Vers des Tages”, versetul scris elegant și lista rubricilor. Nu se derulează dacă totul încape.',
  },
  {
    id: 'launcher6',
    title: 'Launcher 06 (imagine + „ceas” mare), doar pe telefon',
    text: 'Imagine la alegere, cu „Vers des Tages”, capitolul și versetul („1,2”) mare, subțire, luminos, cartonaș de sticlă pentru verset și rubricile pe o singură coloană. Imaginea se mișcă foarte lent. Nu se derulează dacă totul încape.',
  },
  {
    id: 'launcher7',
    title: 'Launcher 07 (Swiss Editorial: tipografie de revistă), doar pe telefon',
    text: 'Fără imagine: fundal mat (cărbune pe tema întunecată, hârtie crem pe cea luminoasă), linii foarte subțiri, rubrici în text foarte mare, cu numărul de articole la exponent (Blogs ¹²). La atingere apare o previzualizare a celui mai nou articol din rubrică.',
  },
  {
    id: 'launcher8',
    title: 'Launcher 08 (Cronologie verticală), doar pe telefon',
    text: 'O linie verticală subțire, pe stânga, cu puncte: Vers des Tages, Tägliche Andacht, Neuestes Zeugnis, Letzter Blog. Dă senzația unui jurnal spiritual zilnic; dedesubt vin celelalte rubrici.',
  },
  {
    id: 'launcher9',
    title: 'Launcher 09 (Schiță în creion, pagină de matematică), doar pe telefon',
    text: 'Negru și alb (pe tema întunecată / luminoasă), cu nuanțe de gri, ca o pagină de matematică scrisă de mână în creion: pătrățele, scris de mână, linii tremurate. Versetul zilei și rubricile arată ca într-un caiet de schițe.',
  },
];

export const DESKTOP_LAYOUTS: { id: DesktopLayout; title: string; text: string }[] = [
  { id: 'classic', title: 'Clasic (ca până acum)', text: 'Desktopul rămâne exact cum este acum: bara de sus și pagina principală cu secțiuni.' },
  {
    id: 'split',
    title: 'Desktop 02 (Split-Screen Editorial)',
    text: 'De la 1024 px lățime, ecranul se împarte în două: în stânga un panou fix (versetul zilei, rubricile, cu linie aurie la rubrica activă), care nu se reîncarcă la schimbarea paginii; în dreapta spațiul de lectură. Pe prima pagină, dreapta arată „Letzte Blogs” și „Aktuelle Zeugnisse” ca listă editorială. În articole apare „Fokus-Modus”, care strânge panoul la o bară de 80 px. Pe telefon nu se schimbă nimic.',
  },
];

export const LANG_ICONS: { id: LangIcon; title: string; text: string }[] = [
  { id: 'flag', title: 'Steag colorat (ca până acum)', text: 'Steagul limbii alese, în bara de jos.' },
  { id: 'globe', title: 'Glob pământesc (monocrom)', text: 'Pictogramă cu contur, în stilul celorlalte pictograme din bară, fără culori stridente.' },
  { id: 'code', title: 'Codul limbii („DE”)', text: 'Doar textul DE / EN / RO / RU, în stilul celorlalte pictograme.' },
];

export const LIST_STYLES: { id: ListStyle; title: string; text: string }[] = [
  { id: 'auto', title: 'Automat (ca până acum)', text: 'Dacă ai ales un Launcher, paginile Blogs și Zeugnisse sunt în stilul lui (listă curată, cu alfabetul „val”); la „Clasic” rămân ca până acum.' },
  { id: 'launcher', title: 'Mereu lista curată (stil Launcher 01 / Spotify)', text: 'Blogs și Zeugnisse arată ca la Launcher 01, indiferent de launcherul ales pentru pagina principală (și la Clasic). Doar pe telefon.' },
  { id: 'classic', title: 'Mereu lista clasică', text: 'Blogs și Zeugnisse arată ca înainte de launchere, chiar dacă pagina principală e în stil Launcher.' },
];

export const TEST_COVER_TEXTS: { id: TestCoverText; title: string; text: string }[] = [
  { id: 'roman', title: 'Cifra romană a capitolului (I, II, III… P la Prolog)', text: 'Peste imagine apare doar cifra romană, mare și clară.' },
  { id: 'numeral', title: 'Cifră mare + rubrica (fără număr repetat)', text: 'Cifra romană în centru, cu o linie fină și numele rubricii dedesubt. Numărul mărturiei (00, 01…) apare doar în titlu, nu și pe copertă.' },
  { id: 'poster', title: 'Afiș: imaginea curată, capitolul și rubrica jos', text: 'Imaginea se vede aproape întreagă; jos, pe un văl discret, scrie „KAPITEL 2” și rubrica. Cel mai curat; numărul apare doar în titlu.' },
  { id: 'chapter', title: 'Capitolul și numărul („KAPITEL 1” și dedesubt „05”)', text: 'Pe coperta mare apar numele capitolului și numărul mărturiei; în liste rămâne cifra romană.' },
  { id: 'chapterRubric', title: 'Ca mai sus + numele rubricii („Zeugnisse: Auch heute noch!”)', text: 'Deasupra capitolului apare și rubrica principală.' },
  { id: 'none', title: 'Fără text peste imagine', text: 'Doar imaginea (sau „R.” dacă nu există).' },
];

export const PLAY_BTNS: { id: PlayBtn; title: string; text: string }[] = [
  { id: 'solid', title: 'Plin (ca până acum)', text: 'Buton Play alb pe tema întunecată, negru pe cea luminoasă.' },
  { id: 'glass', title: 'Adaptat (sticlă transparentă)', text: 'Buton semi-transparent, cu contur subțire, ca fundalul playerului: nu mai atrage toată atenția.' },
];

export const THEME_STYLES: { id: ThemeStyle; title: string; text: string; bg: { dark: string; light: string } }[] = [
  { id: 'classic', title: 'Clasic (ca până acum)', text: 'Negru cu text alb și alb cu text negru.', bg: { dark: '#000000', light: '#ffffff' } },
  { id: 'paper', title: 'Hârtie', text: 'Pe tema întunecată: maro închis cu text crem. Pe cea luminoasă: hârtie crem cu text maro închis.', bg: { dark: '#1a120b', light: '#f3ead7' } },
  { id: 'midnight', title: 'Noapte albastră', text: 'Albastru-negru cu text rece, aproape alb; pe lumină, alb-albăstrui cu text bleumarin.', bg: { dark: '#0a1020', light: '#f2f5fa' } },
  { id: 'forest', title: 'Pădure', text: 'Verde foarte închis cu text crem-verzui; pe lumină, alb-verzui cu text verde închis.', bg: { dark: '#0c1712', light: '#eff4ee' } },
  { id: 'stone', title: 'Piatră', text: 'Gri cald, sobru: antracit cu text deschis; pe lumină, gri-bej cu text aproape negru.', bg: { dark: '#171614', light: '#efeeea' } },
  { id: 'glass', title: 'Sticlă', text: 'Fundal cu lumină difuză (albastru, mov, turcoaz), pagini transparente și carduri din sticlă mată.', bg: { dark: '#090c1c', light: '#e2eaff' } },
  { id: 'ocean', title: 'Ocean', text: 'Albastru-verzui adânc cu text albăstrui-pal; pe lumină, alb marin cu text petrol.', bg: { dark: '#06141c', light: '#eaf6f9' } },
  { id: 'lavender', title: 'Lavandă', text: 'Violet-negru cu text lila deschis; pe lumină, alb-lila cu text violet închis.', bg: { dark: '#100c1c', light: '#f3f0fc' } },
  { id: 'sand', title: 'Nisip', text: 'Espresso cu text de nisip; pe lumină, nisip deschis cu text teracotă închisă.', bg: { dark: '#1e110c', light: '#f8ecdc' } },
  { id: 'rose', title: 'Trandafir', text: 'Prună foarte închis cu text roz-pal; pe lumină, alb-roz cu text vișiniu închis.', bg: { dark: '#1b0e14', light: '#fcf0f4' } },
  { id: 'graphite', title: 'Grafit', text: 'Gri rece, modern: grafit cu text clar; pe lumină, gri-argintiu cu text antracit.', bg: { dark: '#121417', light: '#eceff3' } },
  { id: 'ember', title: 'Jar', text: 'Brun-negru cald cu text de chihlimbar deschis; pe lumină, crem-auriu cu text brun adânc.', bg: { dark: '#180e08', light: '#fdf4e2' } },
  { id: 'cream', title: 'Crem', text: 'Crem închis, cald, cu text crem deschis; pe lumină, crem deschis cu text maro-cenușiu închis. Fără negru și alb pur.', bg: { dark: '#2b2823', light: '#f7f0e0' } },
];

/** Culoarea barei de stare a telefonului pentru un stil și o temă. */
export function themeColorFor(style: ThemeStyle | string | undefined, mode: 'dark' | 'light'): string {
  const s = THEME_STYLES.find((x) => x.id === style) ?? THEME_STYLES[0];
  return s.bg[mode];
}

export const MINI_PLAYERS: { id: MiniPlayerStyle; title: string; text: string }[] = [
  { id: 'off', title: 'Dezactivat (ca până acum)', text: 'Când schimbi pagina, audio-ul simplu se oprește, ca în prezent.' },
  { id: 'bar', title: 'Bară subțire deasupra meniului', text: 'Pe toată lățimea: copertă mică, titlu, play/pauză și o linie de progres (ca la YouTube Music).' },
  { id: 'pill', title: 'Pastilă plutitoare', text: 'Rotunjită, centrată, cu copertă rotundă, titlu și play/pauză.' },
  { id: 'card', title: 'Card mai mare', text: 'Copertă mai mare, titlu pe două rânduri, butoane înainte/înapoi și bară de progres.' },
  { id: 'glass', title: 'Sticlă mată', text: 'Pastilă transparentă cu blur, ca la Telegram.' },
  { id: 'minimal', title: 'Minimal', text: 'Doar titlul și play/pauză, fără copertă și fără fundal.' },
  { id: 'line', title: 'Linie de progres', text: 'Extrem de subțire: o linie de progres și un buton mic de play/pauză.' },
  { id: 'island', title: 'Insulă (mereu închisă la culoare)', text: 'Capsulă neagră cu copertă rotundă, titlu și play/pauză, la fel pe tema luminoasă și pe cea întunecată.' },
  { id: 'equalizer', title: 'Egalizator', text: 'Pastilă cu patru bare mici care dansează în ritmul redării, titlu și play/pauză.' },
  { id: 'outline', title: 'Contur', text: 'Fără fundal plin: doar un contur subțire în culoarea temei, cu titlu și play/pauză.' },
  { id: 'tab', title: 'Pastilă mică în dreapta', text: 'Ocupă foarte puțin loc: copertă rotundă, play/pauză și ✕, lângă marginea din dreapta.' },
  { id: 'ticket', title: 'Bilet', text: 'Dreptunghi cu colțuri fine: copertă în stânga, linie punctată, titlu și butoane în dreapta.' },
  { id: 'ticketglass', title: 'Bilet din sticlă mată', text: 'La fel ca Bilet, dar translucid, cu pagina încețoșată în spate, ca bara de jos din sticlă.' },
  { id: 'disc', title: 'Disc', text: 'Un disc rotund care se învârtește cu coperta cât timp se redă; atingi discul pentru fereastra mare.' },
];

export const MINI_SHEET_FX: { id: MiniSheetFx; title: string; text: string }[] = [
  { id: 'none', title: 'Fără efect (ca până acum)', text: 'Fereastra apare pe loc.' },
  { id: 'rise', title: 'Urcare lină', text: 'Fereastra urcă de jos, cu o frână fină la final.' },
  { id: 'fade', title: 'Estompare', text: 'Fereastra apare treptat.' },
  { id: 'zoom', title: 'Zoom blând', text: 'Fereastra crește ușor din centru, cu o mică urcare.' },
  { id: 'blur', title: 'Încețoșare → clar', text: 'Fereastra se limpezește din ceață, urcând puțin.' },
  { id: 'spring', title: 'Arc', text: 'Urcă de jos, depășește puțin și se așază la loc.' },
  { id: 'curtain', title: 'Perdea', text: 'Se deschide de jos în sus, ca o perdea.' },
];

export const MINI_SHEETS: { id: MiniSheetStyle; title: string; text: string }[] = [
  { id: 'classic', title: 'Clasic (cel vechi)', text: 'Fereastra de până acum: copertă mică, bară de progres, −15 / +30, temporizator și lista.' },
  { id: 'clear00', title: 'Clar 00 (cel de la început)', text: 'Clar așa cum era înainte de îmbunătățiri: totul se derulează împreună (copertă, comenzi, lista întreagă a rubricii), cu titlul piesei anterioare și al celei următoare sub comenzi. Doar numărul („05 / 12”), ordinea subtitlului și fontul Montserrat sunt cele corectate.' },
  { id: 'clear', title: 'Clar (comenzi fixe, capitole pliabile)', text: 'Coperta și „Acum rulează” sus; comenzile (progres, ‹ ▶ ›) rămân FIXE jos, mereu la îndemâna degetului, iar lista rubricii / capitolului se derulează deasupra lor. Capitolele se pliază (se deschide doar cel curent), deci și 20 de capitole cu 20 de mărturii rămân ușor de parcurs.' },
  { id: 'deck', title: 'Deck (cel mai practic)', text: 'Antet mic fix sus (copertă + titlu), comenzile fixe jos, iar la mijloc o bară cu capitolele (Prolog, Kapitel 1, 2…) ca să sari direct la capitolul dorit: se arată doar piesele capitolului ales. Cel mai simplu de folosit cu liste foarte lungi.' },
  { id: 'deck2', title: 'Deck 2 (Deck, mai aerisit)', text: 'Ca Deck, dar sub titlul listei scrie discret și capitolul („KAPITEL 1”), iar comenzile stau puțin mai jos, cu bara de progres mai departe de zona unde derulezi lista, ca să nu o atingi din greșeală.' },
  { id: 'aura', title: 'Aura (nou)', text: 'Coperta mare pe fundal luminos din aceeași imagine, titlul mare, iar în loc de listă lungă: un șir orizontal de cărți (piesele capitolului) pe care le tragi cu degetul. Comenzile mari, fixe jos. Se simte ca un player de muzică modern, fără derulat fără sfârșit.' },
  { id: 'aura2', title: 'Aura 02 (Aura, totul pe un singur ecran)', text: 'Același design ca Aura, dar gândit să încapă pe un singur ecran: coperta mare se potrivește înălțimii telefonului, butonul spre mărturia scrisă stă în colțul din stânga sus, iar șirul de piese și „Ganze Liste” (cu o săgeată care se mișcă, ca să se vadă că se poate deschide) se văd fără derulat. Fără „Beenden” (ai ✕ și „înapoi”). Se adaptează și la tema luminoasă.' },
  { id: 'aura3', title: 'Aura 03 (se încadrează singură, perfect)', text: 'Ca Aura 02, dar cu fereastra pe aproape tot ecranul și coperta care se mărește sau se micșorează singură, exact cât să încapă totul: copertă, capitole, șirul de piese (cea din mijloc puțin mai mare), „Ganze Liste” — niciodată ascuns sub bara de progres. Bara de progres e mai jos, departe de „Ganze Liste”. La glisarea pieselor telefonul vibrează fin. Adaptat la tema luminoasă și la cea întunecată.' },
  { id: 'auradeck', title: 'Aura DECK MIX (cea mai specială)', text: 'Aura + Deck 2 într-una: fundal luminos din coperta piesei, antet aerisit fix sus, capitolele ca pastile, titlul listei cu „KAPITEL …” dedesubt, un șir de cărți mari în care piesa curentă crește și celelalte se retrag, iar jos o bară de comenzi de sticlă, cu butonul Play înconjurat de un inel care arată cât s-a ascultat din piesă. Fără „Beenden”; „Ganze Liste” cu săgeată animată. Se adaptează la tema luminoasă.' },
  { id: 'auradeck2', title: 'Aura Deck Mix 02 (se încadrează singură)', text: 'Aura Deck Mix așa cum îl știi, dar cărțile din șir se măresc sau se micșorează singure, cât să încapă totul pe ecran, inclusiv „Ganze Liste” (cu săgeata care se mișcă), fără să fie ascuns sub bara de comenzi. La glisare stânga-dreapta telefonul vibrează fin la fiecare piesă. Adaptat la tema luminoasă și la cea întunecată.' },
  { id: 'thumb', title: 'Degetul mare (nou)', text: 'Gândit pentru o singură mână: totul important e jos, la îndemâna degetului mare. Vezi doar piesa curentă și „Urmează” (următoarele 3); „Toată lista” se deschide doar dacă o ceri. Zero derulat inutil, zero frică de a atinge ceva greșit.' },
  { id: 'modern', title: 'Modern', text: 'Copertă mare la mijloc, titlu care se mișcă dacă e lung, buton spre articol, înainte/înapoi (ține apăsat = derulare), opțiuni de redare, lista cu imagini și categorii, apoi recomandate, ultimele și serii.' },
  { id: 'cover', title: 'Modern, fundal din copertă', text: 'La fel ca Modern, dar cu coperta încețoșată pe tot fundalul și text alb.' },
  { id: 'compact', title: 'Modern compact', text: 'Fără copertă mare: un rând cu imaginea, titlul și butoanele, apoi aceleași liste. Ocupă puțin loc.' },
  { id: 'vinyl', title: 'Vinil', text: 'Coperta e un disc rotund care se învârtește cât timp se redă.' },
  { id: 'poster', title: 'Afiș', text: 'Coperta ocupă partea de sus pe toată lățimea, cu titlul scris peste ea.' },
  { id: 'quiet', title: 'Liniștit', text: 'Fără copertă mare: titlul mare, scris ca într-o carte, apoi comenzile. Foarte curat.' },
  { id: 'split', title: 'Împărțit', text: 'Coperta în stânga, iar titlul, categoria și butonul spre articol în dreapta; dedesubt, comenzile.' },
  { id: 'glass', title: 'Sticlă', text: 'Fereastră translucidă, cu pagina încețoșată în spate și o lumină din copertă.' },
  { id: 'paper', title: 'Hârtie', text: 'Ton cald de hârtie și literă cu serife, ca la lectura de seară, pe orice temă.' },
  { id: 'frost', title: 'Sticlă mată (puțin transparentă)', text: 'Ca Sticla, dar mult mai opacă: pagina din spate abia se ghicește, textele rămân foarte clare.' },
  { id: 'mist', title: 'Ceață (transparență medie)', text: 'Între Sticlă și Sticlă mată: pagina încețoșată se vede discret, cu o lumină din copertă.' },
  { id: 'pearl', title: 'Perlă', text: 'Sticlă lăptoasă, deschisă la culoare pe orice temă, cu o strălucire fină din copertă.' },
  { id: 'smoke', title: 'Fum (sticlă închisă)', text: 'Sticlă afumată, mereu închisă la culoare, cu text alb, pe orice temă.' },
];

export const UI_TOGGLES: { key: UiToggleKey; group: string; title: string; text: string }[] = [
  { key: 'queue', group: 'Ascultare', title: 'Hörliste (listă de așteptare)', text: 'Activat: în player apare secțiunea „Hörliste” și butonul „În die Hörliste” la blog. Dezactivat: dispar amândouă, iar playerul arată sus lista care rulează acum (ex. „Zeugnisse: Auch heute noch”, cu capitole și numere).' },
  { key: 'launcherInstant', group: 'Launcher (doar dacă e ales mai sus)', title: 'Pagina principală apare direct, fără animație', text: 'Oprit = versetul apare lin, apoi rubricile vin rapid, una după alta. Pornit = tot ecranul apare dintr-o dată.' },
  { key: 'resumePos', group: 'Ascultare', title: 'Memorarea locului unde ai rămas (la fiecare blog)', text: 'La Play, audio-ul continuă de unde a fost oprit data trecută, separat pentru fiecare blog.' },
  { key: 'sleepTimer', group: 'Ascultare', title: 'Temporizator de somn', text: 'Din playerul mic: 15 / 30 / 45 / 60 min sau până la sfârșitul blogului.' },
  { key: 'offlineAudio', group: 'Ascultare', title: 'Ascultare offline', text: '„Salvează pe telefon” pentru audio-ul pregenerat, ca să meargă fără internet (se salvează în aplicație).' },
  { key: 'hideInlinePlayer', group: 'Ascultare', title: 'Ascunde playerul din articol (rămâne doar „Ascultă acum”)', text: 'Funcționează doar cu playerul mic pornit: bara cu Play, progres și viteză din articol dispare, iar „Ascultă acum” construiește singur audio-ul (ca Play-ul simplu). Play Blog rămâne.' },
  { key: 'todayStreak', group: 'Pagina principală', title: 'Contor de zile la rând (discret)', text: 'O linie mică în cardul „Azi”: „3 zile la rând”. Fără presiune, nu apare niciun mesaj negativ.' },
  { key: 'todayListen', group: 'Pagina principală', title: 'Buton „Ascultă” în cardul „Azi”', text: 'Ultimul blog cu audio pregenerat, cu un buton care îl pornește direct în playerul mic.' },
  { key: 'continueCard', group: 'Ascultare', title: 'Card „Weiter hören” (continuă ascultarea)', text: 'Pe pagina principală (Launcher), un rând discret cu ultimul lucru ASCULTAT de cititor și un buton care îl reia exact de unde a rămas. Apare doar dacă playerul mic nu e pe ecran. Nu confunda cu „Continuă lectura” (citit) din „Funcții pentru cititori” și nici cu „Ascultă” din cardul „Azi” (ultimul blog nou).' },
  { key: 'playbackSpeed', group: 'Ascultare', title: 'Viteza de redare în playerul mic', text: 'Un buton mic (0,85× / 1× / 1,15× / 1,25×) lângă Play. Schimbă doar viteza, fără să regenereze audio-ul și fără costuri.' },
  { key: 'searchSuggest', group: 'Căutare', title: 'Căutare cu sugestii', text: 'Când căutarea e goală: serii, categorii și etichete populare, ca să ating și să caute.' },
  { key: 'searchPlay', group: 'Căutare', title: 'Căutare în textul mărturiilor + „Ascultă” din rezultat', text: 'Căutarea găsește și în textul mărturiilor (nu doar în titluri), arată fragmentul găsit și are un buton care pornește mărturia direct în playerul mic.' },
  { key: 'seriesProgress', group: 'Serii', title: 'Progres în serii + pagină pentru fiecare serie', text: 'Câte bloguri din serie ai citit („3 din 7”), cu bară de progres, și o pagină a seriei cu buton „Continuă”.' },
  { key: 'chapterProgress', group: 'Zeugnisse', title: 'Progres pe capitole', text: 'În cuprinsul Zeugnisse: o bifă discretă la mărturiile ascultate sau citite și „4 din 12” la fiecare capitol. Se ține minte doar pe telefonul cititorului.' },
  { key: 'bookmarks', group: 'Cititor', title: 'Marcaje și note: „Meine Stellen”', text: 'În articole și mărturii, lângă „Als Bild teilen” apare un semn de carte: cititorul salvează propoziția aleasă, apoi îi adaugă o notă privată. Lista apare doar în meniul „Mehr”, nu pe pagina principală. Totul rămâne pe telefonul lui, fără cont. Merge și cu „Text protejat”.' },
  { key: 'autoExpandPlayer', group: 'Ascultare', title: 'Playerul se deschide mare când pornești ceva', text: 'Când cititorul apasă Play la o rubrică, un capitol, o mărturie sau un blog, fereastra mare a playerului se deschide singură (se închide cu ✕ și rămâne bara mică). Oprit = pornește doar bara mică.' },
  { key: 'swipeHaptics', group: 'Ascultare', title: 'Vibrație fină la glisarea pieselor (Aura 03, Aura Deck Mix)', text: 'Când cititorul trage șirul de piese stânga-dreapta, telefonul vibrează scurt la fiecare piesă care trece prin mijloc, ca un „clic” fizic. Merge doar pe telefoanele Android; pe iPhone browserul nu permite vibrația.' },
  { key: 'lockedGap', group: 'Ascultare', title: 'Pauză de 2 secunde între piese și cu ecranul blocat (experimental)', text: 'Cu ecranul deschis, între două piese din listă sunt 2 secunde de liniște. Cu ecranul blocat, piesele merg una după alta fără pauză, pentru că pe unele telefoane o pauză acolo făcea următoarea piesă să rămână mută. Bifat = pauza e și cu ecranul blocat. Dacă pierzi sunetul după ce o pornești, debifează.' },
  { key: 'keepScreenOn', group: 'Ascultare', title: 'Ecranul nu se stinge cât ascultă (ca la YouTube)', text: 'Cât timp rulează ceva și aplicația e deschisă pe ecran, telefonul nu mai stinge singur ecranul. La pauză se stinge normal; cu butonul de pornire poate fi blocat oricând, iar sunetul continuă.' },
  { key: 'screenGuard', group: 'Protecție', title: 'Protecție împotriva capturilor de ecran (doar pentru cititori, nu pentru admin)', text: 'Oprește tipărirea, ascunde pagina când apare PrintScreen sau când aplicația trece în fundal și blochează salvarea imaginilor. IMPORTANT: un site / o aplicație instalată din browser NU poate bloca complet captura de ecran făcută cu butoanele telefonului; asta se poate doar într-o aplicație Android nativă. Adminul nu e afectat.' },
  { key: 'screenWatermark', group: 'Protecție', title: 'Filigran discret pe ecran (descurajează captura)', text: 'Un text foarte fin „RADIKAL.” repetat peste pagină, pentru cititori (nu pentru admin). Dacă cineva face totuși o captură, se vede de unde vine.' },

  { key: 'calmEffects', group: 'Efecte', title: 'Efecte liniștite (fără glitch)', text: 'Oprește tremurul de la schimbarea temei/limbii: tema se schimbă întotdeauna lin, iar limba fie lin, fie pe loc.' },
];

export const BAR_BEHAVIORS: { id: BarBehavior; title: string; text: string }[] = [
  { id: 'always', title: 'Mereu vizibilă', text: 'Bara rămâne pe ecran tot timpul, ca până acum.' },
  { id: 'slide', title: 'Se ascunde la derulare în jos, reapare la derulare în sus', text: 'Comportamentul clasic din aplicații (Instagram, Chrome).' },
  { id: 'idle', title: 'Se ascunde cât derulezi, reapare când te oprești', text: 'Bara coboară când derulezi (în ambele sensuri) și revine singură, imediat ce ai terminat de derulat.' },
  { id: 'shrink', title: 'Se face mică (doar iconițe) la derulare în jos', text: 'Rămâne pe ecran, dar fără texte și mai joasă; revine la derulare în sus.' },
  { id: 'fade', title: 'Devine aproape transparentă cât derulezi', text: 'Nu se mișcă, doar se estompează; revine când te oprești.' },
  { id: 'articles', title: 'Se ascunde doar în articole', text: 'Pe celelalte pagini rămâne mereu; în articole se ascunde la derulare în jos.' },
];

export const BAR_STYLES: { id: BarStyle; title: string; text: string }[] = [
  { id: 'pill', title: 'Pastilă plutitoare (actuală)', text: 'Bară mică, rotunjită, centrată deasupra marginii de jos.' },
  { id: 'pillglass', title: 'Pastilă plutitoare, sticlă mată', text: 'Aceeași pastilă, dar cu fundal transparent și blur.' },
  { id: 'edge', title: 'Bară lipită de margini', text: 'Pe toată lățimea, lipită de stânga, dreapta și jos, cu linie fină deasupra (ca la YouTube Music).' },
  { id: 'edgeglass', title: 'Bară lipită de margini, sticlă mată', text: 'Pe toată lățimea, cu fundal semi-transparent și blur.' },
  { id: 'glass', title: 'Pastilă lată, sticlă mată', text: 'Plutitoare, mai lată, cu blur puternic și fundal transparent (ca la Telegram).' },
  { id: 'floatbar', title: 'Bară lată plutitoare, solidă', text: 'Aproape pe toată lățimea, rotunjită, cu margine de jur împrejur.' },
  { id: 'invert', title: 'Contrast inversat', text: 'Pastilă închisă pe tema luminoasă și deschisă pe tema întunecată.' },
  { id: 'minimal', title: 'Minimală', text: 'Fără chenar și fără fundal: doar iconițele, cu o umbră fină.' },
  { id: 'dock', title: 'Doc compact', text: 'Doar iconițe, într-o pastilă mică, fără texte.' },
  { id: 'dockglass', title: 'Doc compact, sticlă mată', text: 'Doar iconițe, pastilă mică transparentă cu blur.' },
  { id: 'bubble', title: 'Bulă', text: 'Plutitoare, fără chenar, cu o umbră largă și moale.' },
  { id: 'outline', title: 'Contur', text: 'Fără fundal plin: doar un contur subțire în culoarea temei.' },
  { id: 'night', title: 'Noapte (mereu închisă)', text: 'Pastilă neagră cu iconițe albe, la fel pe tema luminoasă și pe cea întunecată.' },
  { id: 'paper', title: 'Hârtie', text: 'Ton cald de hârtie, cu text cu serife, ca la lectura de seară.' },
  { id: 'island', title: 'Insulă', text: 'Capsulă mică, neagră, doar cu iconițe, ca un „dynamic island”.' },
  { id: 'ribbon', title: 'Panglică', text: 'Pe toată lățimea, lipită de jos, cu colțurile de sus rotunjite și o umbră ușoară în sus.' },
];

export const THEME_FX: { id: ThemeFx; title: string; text: string }[] = [
  { id: 'fade', title: 'Trecere lină', text: 'Ecranul nou apare treptat peste cel vechi.' },
  { id: 'circle', title: 'Cerc din buton', text: 'Un cerc crește din butonul apăsat și acoperă tot ecranul.' },
  { id: 'iris', title: 'Cerc din centru', text: 'Un cerc crește din mijlocul ecranului (ca un diafragm).' },
  { id: 'wipe', title: 'Perdea laterală (stânga → dreapta)', text: 'Noua temă „glisează” de la stânga la dreapta.' },
  { id: 'wipeR', title: 'Perdea laterală (dreapta → stânga)', text: 'Noua temă „glisează” de la dreapta la stânga.' },
  { id: 'curtain', title: 'Perdea de sus în jos', text: 'Noua temă coboară de sus, ca o perdea.' },
  { id: 'rise', title: 'Perdea de jos în sus', text: 'Noua temă urcă de jos, ca o cortină care se ridică.' },
  { id: 'split', title: 'Deschidere din mijloc (orizontal)', text: 'Noua temă se deschide din mijloc spre stânga și dreapta.' },
  { id: 'vsplit', title: 'Deschidere din mijloc (vertical)', text: 'Noua temă se deschide din mijloc spre sus și jos.' },
  { id: 'diagonal', title: 'Diagonală', text: 'Noua temă crește dintr-un colț, pe diagonală.' },
  { id: 'slide', title: 'Glisare', text: 'Ecranul nou intră „împingând” ușor ecranul vechi.' },
  { id: 'flash', title: 'Sclipire', text: 'Trecere lină, cu o scurtă sclipire de lumină.' },
  { id: 'shake', title: 'Tremur de iconițe', text: 'Trecere lină, iar iconițele, butoanele și textele tremură o clipă.' },
  { id: 'dissolve', title: 'Estompare', text: 'Ecranul vechi se încețoșează, iar cel nou se limpezește.' },
  { id: 'zoom', title: 'Zoom blând', text: 'Ecranul nou apare ușor mărit și se așază la loc.' },
];

export const LANG_FX: { id: LangFx; title: string; text: string }[] = [
  { id: 'shake', title: 'Tremur scurt', text: 'Textele și butoanele tremură o clipă, în culorile temei curente.' },
  { id: 'fade', title: 'Estompare', text: 'Conținutul se estompează și revine în noua limbă.' },
  { id: 'blur', title: 'Încețoșare', text: 'Conținutul se încețoșează o clipă și se limpezește.' },
  { id: 'rise', title: 'Urcare ușoară', text: 'Conținutul coboară puțin și urcă la loc, estompat.' },
  { id: 'none', title: 'Fără efect', text: 'Limba se schimbă pe loc.' },
];

const LS_KEY = 'radikalUiSettings';
const ONE_OF = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

const BG_OK = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= LAUNCHER_BG_COUNT;

/** Alegerile din admin; vechea alegere unica (`launcherBg`) ramane valabila pentru tot ce nu e ales separat. */
function normalizeBgs(v: unknown, legacy: unknown): LauncherBgs {
  const src = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const out = { ...LAUNCHER_BG_DEFAULTS };
  for (const k of LAUNCHER_BG_KEYS) {
    const mine = src[k];
    out[k] = BG_OK(mine) ? mine : BG_OK(legacy) ? legacy : 0;
  }
  return out;
}

const NUM = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Efectele imaginii: doar campurile cunoscute, cu valori in limite (restul ramane cel implicit). */
function normalizeFx(v: unknown): ImageEffectSettings {
  const src = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_IMAGE_EFFECTS;
  return {
    effectNoise: src.effectNoise === true,
    effectGrain: src.effectGrain === true,
    effectSepia: src.effectSepia === true,
    effectVignette: src.effectVignette === true,
    effectBw: src.effectBw === true,
    effectBloom: src.effectBloom === true,
    effectLetterbox: src.effectLetterbox === true,
    effectLightLeak: src.effectLightLeak === true,
    sepiaIntensity: NUM(src.sepiaIntensity, 0, 100, d.sepiaIntensity),
    vignetteIntensity: NUM(src.vignetteIntensity, 0, 100, d.vignetteIntensity),
    grainOpacity: NUM(src.grainOpacity, 0, 100, d.grainOpacity),
    noiseIntensity: NUM(src.noiseIntensity, 0, 100, d.noiseIntensity ?? 35),
    bwIntensity: NUM(src.bwIntensity, 0, 100, d.bwIntensity ?? 50),
    bloomIntensity: NUM(src.bloomIntensity, 0, 100, d.bloomIntensity ?? 50),
    letterboxSize: NUM(src.letterboxSize, 2, 20, d.letterboxSize ?? 8),
    lightLeakIntensity: NUM(src.lightLeakIntensity, 0, 100, d.lightLeakIntensity ?? 50),
  };
}

function normalizeCustom(v: unknown): LauncherCustoms {
  const src = (v && typeof v === 'object' ? v : {}) as Record<string, Record<string, unknown> | undefined>;
  const out = { ...LAUNCHER_CUSTOM_DEFAULTS };
  for (const k of LAUNCHER_BG_KEYS) {
    const mine = src[k];
    const url = typeof mine?.url === 'string' && /^https?:\/\//.test(mine.url) ? mine.url : '';
    out[k] = {
      url,
      tone: mine?.tone === 'light' || mine?.tone === 'dark' ? mine.tone : LAUNCHER_CUSTOM_DEFAULTS[k].tone,
      fx: normalizeFx(mine?.fx),
      brightness: NUM(mine?.brightness, 50, 150, 100),
      contrast: NUM(mine?.contrast, 50, 150, 100),
      blur: NUM(mine?.blur, 0, 20, 0),
    };
  }
  return out;
}

function normalize(v: Partial<UiSettings> | null | undefined): UiSettings {
  const o = v ?? {};
  return {
    appLayout: ONE_OF(o.appLayout, ['classic', ...LAUNCHER_LAYOUTS] as const, UI_DEFAULTS.appLayout),
    desktopLayout: ONE_OF(o.desktopLayout, ['classic', 'split'] as const, UI_DEFAULTS.desktopLayout),
    langIcon: ONE_OF(o.langIcon, ['flag', 'globe', 'code'] as const, UI_DEFAULTS.langIcon),
    listStyle: ONE_OF(o.listStyle, ['auto', 'launcher', 'classic'] as const, UI_DEFAULTS.listStyle),
    // Fara valoare proprie, Zeugnisse urmeaza alegerea de la Blogs (ca inainte sa fie separate).
    listStyleTests: ONE_OF(o.listStyleTests ?? o.listStyle, ['auto', 'launcher', 'classic'] as const, UI_DEFAULTS.listStyleTests),
    heroVerseStyle: ONE_OF(o.heroVerseStyle, HERO_VERSE_STYLES.map((x) => x.id), UI_DEFAULTS.heroVerseStyle),
    playBtn: ONE_OF(o.playBtn, ['solid', 'glass'] as const, UI_DEFAULTS.playBtn),
    desktopImages: typeof o.desktopImages === 'boolean' ? o.desktopImages : UI_DEFAULTS.desktopImages,
    testCoverImage: typeof o.testCoverImage === 'boolean' ? o.testCoverImage : UI_DEFAULTS.testCoverImage,
    testCoverText: ONE_OF(o.testCoverText, ['roman', 'chapter', 'chapterRubric', 'numeral', 'poster', 'none'] as const, UI_DEFAULTS.testCoverText),
    testMusic: normalizeMusic(o.testMusic),
    voiceFx: normalizeVoiceFx(o.voiceFx),
    aboutMode: o.aboutMode === 'short' ? 'short' : 'story',
    aboutShort: normalizeAboutShort(o.aboutShort),
    homeVerseItem: typeof o.homeVerseItem === 'boolean' ? o.homeVerseItem : UI_DEFAULTS.homeVerseItem,
    homeContact: typeof o.homeContact === 'boolean' ? o.homeContact : UI_DEFAULTS.homeContact,
    featuredBlogId: typeof o.featuredBlogId === 'string' ? o.featuredBlogId : '',
    launcherBgs: normalizeBgs(o.launcherBgs, (o as { launcherBg?: unknown }).launcherBg),
    launcherCustom: normalizeCustom(o.launcherCustom),
    latestBlogs: typeof o.latestBlogs === 'boolean' ? o.latestBlogs : UI_DEFAULTS.latestBlogs,
    latestTests: typeof o.latestTests === 'boolean' ? o.latestTests : UI_DEFAULTS.latestTests,
    latestReels: typeof o.latestReels === 'boolean' ? o.latestReels : UI_DEFAULTS.latestReels,
    themeStyle: ONE_OF(o.themeStyle, THEME_STYLES.map((x) => x.id), UI_DEFAULTS.themeStyle),
    barBehavior: ONE_OF(o.barBehavior, BAR_BEHAVIORS.map((x) => x.id), UI_DEFAULTS.barBehavior),
    miniSheetFx: ONE_OF(o.miniSheetFx, MINI_SHEET_FX.map((x) => x.id), UI_DEFAULTS.miniSheetFx),
    barStyle: ONE_OF(o.barStyle, BAR_STYLES.map((x) => x.id), UI_DEFAULTS.barStyle),
    themeFx: ONE_OF(o.themeFx, THEME_FX.map((x) => x.id), UI_DEFAULTS.themeFx),
    langFx: ONE_OF(o.langFx, LANG_FX.map((x) => x.id), UI_DEFAULTS.langFx),
    barAnimated: typeof o.barAnimated === 'boolean' ? o.barAnimated : UI_DEFAULTS.barAnimated,
    miniPlayer: ONE_OF(o.miniPlayer, MINI_PLAYERS.map((x) => x.id), UI_DEFAULTS.miniPlayer),
    miniPlayerSheet: ONE_OF(o.miniPlayerSheet, MINI_SHEETS.map((x) => x.id), UI_DEFAULTS.miniPlayerSheet),
    queue: o.queue === true,
    resumePos: o.resumePos === true,
    sleepTimer: o.sleepTimer === true,
    offlineAudio: o.offlineAudio === true,
    hideInlinePlayer: o.hideInlinePlayer === true,
    todayStreak: o.todayStreak === true,
    todayListen: o.todayListen === true,
    searchSuggest: o.searchSuggest === true,
    seriesProgress: o.seriesProgress === true,
    calmEffects: o.calmEffects === true,
    launcherInstant: o.launcherInstant === true,
    continueCard: o.continueCard === true,
    playbackSpeed: o.playbackSpeed === true,
    searchPlay: o.searchPlay === true,
    chapterProgress: o.chapterProgress === true,
    bookmarks: o.bookmarks === true,
    screenGuard: o.screenGuard !== false,
    screenWatermark: o.screenWatermark === true,
    autoExpandPlayer: o.autoExpandPlayer !== false,
    keepScreenOn: o.keepScreenOn !== false,
    lockedGap: o.lockedGap === true,
    swipeHaptics: o.swipeHaptics !== false,
  };
}

let saved: UiSettings = UI_DEFAULTS;
// Previzualizare din admin: se vede imediat, dar nu se salveaza pana nu apesi „Salveaza".
let preview: UiSettings | null = null;
let cache: Promise<UiSettings> | null = null;
let lastForceAt = 0;

/** Setarile in vigoare acum (previzualizarea, daca exista), fara sa astepti reteaua. */
export function getUiSettingsSync(): UiSettings {
  return preview ?? saved;
}

/** Previzualizeaza setarile (`null` = revine la cele salvate). */
export function setUiPreview(next: UiSettings | null) {
  preview = next;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('radikal-ui-preview'));
}

function remember(s: UiSettings) {
  saved = s;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* ignorat */
  }
}

export function fetchUiSettings(force = false): Promise<UiSettings> {
  if (cache && !force) return cache;
  cache = (async () => {
    try {
      const { data, error } = await getSupabaseClient().from('site_content').select('value').eq('key', UI_SETTINGS_KEY).maybeSingle();
      if (error) return saved;
      const s = normalize(data?.value as Partial<UiSettings> | undefined);
      remember(s);
      return s;
    } catch {
      return saved;
    }
  })();
  return cache;
}

export async function saveUiSettings(next: UiSettings): Promise<void> {
  const { error } = await getSupabaseClient().from('site_content').upsert({ key: UI_SETTINGS_KEY, value: next }, { onConflict: 'key' });
  if (error) throw error;
  cache = null;
  remember(next);
  preview = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('radikal-ui'));
}

export function useUiSettings(): UiSettings {
  const [s, setS] = useState<UiSettings>(UI_DEFAULTS);
  useEffect(() => {
    let alive = true;
    // Mai intai ce stiam de la ultima vizita, ca bara sa nu „sara" la incarcare.
    try {
      const cached = localStorage.getItem(LS_KEY);
      if (cached) saved = normalize(JSON.parse(cached));
    } catch {
      /* ignorat */
    }
    setS(getUiSettingsSync());
    const load = (force: boolean) => {
      if (force) {
        if (Date.now() - lastForceAt < 4000) {
          void fetchUiSettings().then(() => alive && setS(getUiSettingsSync()));
          return;
        }
        lastForceAt = Date.now();
      }
      void fetchUiSettings(force).then(() => alive && setS(getUiSettingsSync()));
    };
    load(false);
    const onVisible = () => document.visibilityState === 'visible' && load(true);
    const onChange = () => load(true);
    const onPreview = () => setS(getUiSettingsSync());
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('radikal-ui', onChange);
    window.addEventListener('radikal-ui-preview', onPreview);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('radikal-ui', onChange);
      window.removeEventListener('radikal-ui-preview', onPreview);
    };
  }, []);
  return s;
}
