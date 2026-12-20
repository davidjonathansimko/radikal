// Textele prezentarilor (Blogs si articol). Se arata o singura data, pe telefon/tableta, si se adapteaza la ce e pornit din admin.

import type { TourStep } from '@/components/PageTour';
import type { UiSettings } from '@/lib/uiSettings';

type Txt = Record<'de' | 'en' | 'ro' | 'ru', string>;
const join = (...parts: (Txt | false | null | undefined)[]): Txt => {
  const list = parts.filter((p): p is Txt => Boolean(p));
  const out = { de: '', en: '', ro: '', ru: '' };
  (['de', 'en', 'ro', 'ru'] as const).forEach((l) => {
    out[l] = list.map((p) => p[l]).join(' ');
  });
  return out;
};

/** Identificatorii tutorialelor (cheia salvata e `radikalTour:<id>`). */
export const TOUR_IDS = { blogs: 'blogs-2', article: 'article-1', reels: 'reels-1', launcherBlogs: 'launcher-blogs-1', launcherMarturii: 'launcher-marturii-1' } as const;

/** Pagina principala are tutorial propriu pentru fiecare aspect: Launcher 01-04, iar la 04 cu sau fara liste sub rubrici. */
export const homeTourVariants = ['launcher', 'launcher2', 'launcher3', 'launcher4', 'launcher4b'] as const;
export const homeTourId = (variant: string, lists: boolean) => `home-${variant}-${lists ? 'l' : 'n'}`;

const miniPlayerStep = (zeugnisse: boolean, speed = false): TourStep => ({
  target: '[data-tour="mini-player"]',
  gesture: 'tap',
  optional: true,
  title: { de: 'Der kleine Player', en: 'The mini player', ro: 'Playerul mic', ru: 'Мини-плеер' },
  text: join(
    {
      de: 'Solange etwas läuft, bleibt dieser Player unten, auch wenn du die Seite wechselst. Mit dem X schließt du ihn; am linken Rand bleibt immer ein kleines Kopfhörer-Symbol, das ihn wieder öffnet.',
      en: 'While something plays, this player stays at the bottom, even when you change pages. Close it with the X; a small headphones icon always stays on the left edge to bring it back.',
      ro: 'Cât timp rulează ceva, acest player rămâne jos, chiar dacă schimbi pagina. Îl închizi cu X; pe marginea stângă rămâne mereu o mică iconiță cu căști, care îl readuce.',
      ru: 'Пока что-то играет, этот плеер остаётся внизу, даже при смене страницы. Закройте его крестиком; слева всегда остаётся значок наушников, который вернёт его.',
    },
    zeugnisse
      ? {
          de: 'Tippe darauf: du siehst die laufende Liste mit Kapiteln, Nummern (00, 01 …) und Dauer, dazu Zufall und Wiederholen als kleine Symbole. Die Liste spielt von selbst weiter.',
          en: 'Tap it: you see the running list with chapters, numbers (00, 01 …) and duration, plus shuffle and repeat as small icons. The list keeps playing on its own.',
          ro: 'Atinge-l: vezi lista care rulează, cu capitole, numere (00, 01 …) și durată, plus aleatoriu și repetare ca iconițe mici. Lista curge singură.',
          ru: 'Нажмите на него: виден текущий список с главами, номерами (00, 01 …) и длительностью, а также значки «вперемешку» и «повтор». Список играет сам.',
        }
      : {
          de: 'Tippe darauf: du siehst die laufende Liste und weitere Blogs mit Dauer, dazu Zufall und Wiederholen als kleine Symbole.',
          en: 'Tap it: you see the running list and more blogs with duration, plus shuffle and repeat as small icons.',
          ro: 'Atinge-l: vezi lista care rulează și alte bloguri, cu durată, plus aleatoriu și repetare ca iconițe mici.',
          ru: 'Нажмите на него: виден текущий список и другие блоги с длительностью, а также значки «вперемешку» и «повтор».',
        },
    speed && {
      de: 'Mit dem kleinen „1×“ änderst du die Geschwindigkeit (0,85× bis 1,25×), ohne dass etwas neu erzeugt wird.',
      en: 'The small “1×” changes the speed (0.85× to 1.25×); nothing has to be generated again.',
      ro: 'Cu micul „1×” schimbi viteza (0,85× – 1,25×), fără să se genereze nimic din nou.',
      ru: 'Маленькая кнопка «1×» меняет скорость (0,85×–1,25×), ничего заново создавать не нужно.',
    },
  ),
});

/** Tutorialul paginii principale in stil Launcher; se adapteaza la aspect, la listele de sub rubrici si la playerul mic. */
export function getLauncherHomeTour(variant: string, ui: Pick<UiSettings, 'miniPlayer'> & Partial<Pick<UiSettings, 'playbackSpeed'>> & { lists: boolean }): TourStep[] {
  const hero = variant === 'launcher4' || variant === 'launcher4b';
  const steps: TourStep[] = [
    {
      target: '[data-tour="home-verse"]',
      gesture: 'tap',
      title: { de: 'Vers des Tages', en: 'Verse of the day', ro: 'Versetul zilei', ru: 'Стих дня' },
      text: {
        de: 'Jeden Tag ein neuer Vers, mit der Bibelstelle.',
        en: 'A new verse every day, with its Bible reference.',
        ro: 'În fiecare zi un verset nou, cu referința biblică.',
        ru: 'Каждый день новый стих, со ссылкой на Писание.',
      },
    },
  ];
  if (hero) {
    steps.push({
      target: '[data-tour="home-more"]',
      gesture: 'scroll',
      title: { de: 'Mehr entdecken', en: 'Discover more', ro: 'Descoperă mai mult', ru: 'Открыть больше' },
      text: {
        de: 'Tippe hier oder wische nach oben: Das Bild gleitet weich weg, die Überschrift rutscht an den Rand und das Menü erscheint.',
        en: 'Tap here or swipe up: the picture slides away softly, the heading moves to the edge and the menu appears.',
        ro: 'Atinge aici sau glisează în sus: imaginea se retrage lin, titlul se mută pe margine și apare meniul.',
        ru: 'Нажмите здесь или проведите вверх: картинка плавно уходит, заголовок смещается к краю и появляется меню.',
      },
    });
  }
  steps.push({
    target: '[data-tour="home-menu"]',
    gesture: 'tap',
    title: { de: 'Das Menü', en: 'The menu', ro: 'Meniul', ru: 'Меню' },
    text: {
      de: 'Tippe auf eine Rubrik, um sie zu öffnen. „Mehr“ öffnet das Menü mit allem Übrigen, was hier nicht steht (Rechtliches, Benachrichtigungen, Konto). Mit der Zurück-Taste schließt du es.',
      en: 'Tap a section to open it. “More” opens the menu with everything not shown here (legal, notifications, account). The back button closes it.',
      ro: 'Atinge o rubrică ca s-o deschizi. „Mehr” deschide meniul cu tot ce nu e aici (aspecte legale, notificări, cont). Butonul înapoi îl închide.',
      ru: 'Нажмите на раздел, чтобы открыть его. «Ещё» открывает меню со всем, чего здесь нет (правовое, уведомления, аккаунт). Кнопка «назад» закрывает его.',
    },
  });
  if (ui.lists) {
    steps.push({
      target: '[data-tour="home-latest"]',
      gesture: 'scroll',
      optional: true,
      title: { de: 'Das Neueste', en: 'The latest', ro: 'Cele mai noi', ru: 'Новое' },
      text: {
        de: 'Wische nach oben: unter dem Menü stehen die neuesten Blogs (der erste groß) und Zeugnisse. Tippe auf einen Eintrag, um ihn zu öffnen.',
        en: 'Swipe up: below the menu are the latest blogs (the first one large) and testimonies. Tap an entry to open it.',
        ro: 'Glisează în sus: sub meniu sunt cele mai noi bloguri (primul mare) și mărturii. Atinge o intrare ca s-o deschizi.',
        ru: 'Проведите вверх: под меню — новые блоги (первый крупно) и свидетельства. Нажмите на запись, чтобы открыть.',
      },
    });
  }
  if (ui.miniPlayer !== 'off') steps.push(miniPlayerStep(true, Boolean(ui.playbackSpeed)));
  return steps;
}

/** Tutorialul listei in stil Launcher, la Blogs sau Zeugnisse (alfabetul „val", pastilele, cuprinsul pe rubrici). */
export function getLauncherListTour(kind: 'blogs' | 'marturii', ui: Pick<UiSettings, 'miniPlayer'> & Partial<Pick<UiSettings, 'playbackSpeed'>>): TourStep[] {
  const steps: TourStep[] = [
    {
      target: '[data-tour="lb-pills"]',
      gesture: 'swipe',
      title: { de: 'Sortieren und filtern', en: 'Sort and filter', ro: 'Sortare și filtre', ru: 'Сортировка и фильтры' },
      text: join(
        {
          de: 'Wische nach links und rechts: neueste zuerst, A–Z oder eine Kategorie.',
          en: 'Swipe left and right: newest first, A–Z or a category.',
          ro: 'Glisează la stânga și la dreapta: cele mai noi, A–Z sau o categorie.',
          ru: 'Листайте влево и вправо: сначала новые, A–Z или категория.',
        },
        kind === 'marturii' && {
          de: 'Mit „Rubriken“ siehst du das Inhaltsverzeichnis.',
          en: '“Sections” shows the table of contents.',
          ro: 'Cu „Rubrici” vezi cuprinsul.',
          ru: '«Разделы» показывает оглавление.',
        },
      ),
    },
  ];
  if (kind === 'marturii') {
    steps.push({
      target: '[data-testid="launcher-tree"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Rubriken', en: 'Sections', ro: 'Rubrici', ru: 'Разделы' },
      text: {
        de: 'Tippe auf eine Rubrik, um ihre Zeugnisse aufzuklappen, in der Reihenfolge der Kapitel.',
        en: 'Tap a section to unfold its testimonies, in chapter order.',
        ro: 'Atinge o rubrică ca să-i deschizi mărturiile, în ordinea capitolelor.',
        ru: 'Нажмите на раздел, чтобы раскрыть его свидетельства — в порядке глав.',
      },
    });
  }
  steps.push(
    {
      target: '[data-tour="lb-row"]',
      gesture: 'tap',
      optional: true,
      title: kind === 'blogs' ? { de: 'Die Liste', en: 'The list', ro: 'Lista', ru: 'Список' } : { de: 'Die Zeugnisse', en: 'The testimonies', ro: 'Mărturiile', ru: 'Свидетельства' },
      text: {
        de: 'Tippe auf einen Eintrag, um zu lesen. Rechts siehst du, wann er erschien und wie lange das Lesen dauert; ein Häkchen zeigt, was du schon gelesen hast.',
        en: 'Tap an entry to read it. You see when it appeared and how long it takes to read; a check mark shows what you have already read.',
        ro: 'Atinge o intrare ca s-o citești. Vezi când a apărut și cât durează citirea; o bifă arată ce ai citit deja.',
        ru: 'Нажмите на запись, чтобы читать. Видно, когда она вышла и сколько занимает чтение; галочка отмечает прочитанное.',
      },
    },
    {
      target: '[data-testid="alphabet-wave"]',
      gesture: 'scroll',
      optional: true,
      title: { de: 'Alphabet-Welle', en: 'Alphabet wave', ro: 'Valul alfabetului', ru: 'Алфавитная волна' },
      text: {
        de: 'Streiche am rechten Rand über die Buchstaben (bei A–Z), um sofort zu einem Anfangsbuchstaben zu springen.',
        en: 'Slide your finger over the letters on the right edge (in A–Z) to jump straight to an initial.',
        ro: 'Trage degetul peste litere, pe marginea din dreapta (la A–Z), ca să sari direct la o inițială.',
        ru: 'Проведите пальцем по буквам у правого края (в режиме A–Z), чтобы сразу перейти к нужной букве.',
      },
    },
  );
  if (ui.miniPlayer !== 'off') steps.push(miniPlayerStep(kind === 'marturii', Boolean(ui.playbackSpeed)));
  steps.push({
    target: '[data-tour="archive"]',
    gesture: 'tap',
    optional: true,
    title: { de: 'Archiv', en: 'Archive', ro: 'Arhivă', ru: 'Архив' },
    text: {
      de: 'Hier findest du alles, geordnet nach Jahr und Monat.',
      en: 'Here you find everything, sorted by year and month.',
      ro: 'Aici găsești totul, aranjat pe ani și luni.',
      ru: 'Здесь всё, по годам и месяцам.',
    },
  });
  if (kind === 'blogs') {
    steps.push({
      target: '[data-tour="series"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Serien', en: 'Series', ro: 'Serii', ru: 'Серии' },
      text: {
        de: 'Zusammengehörige Blogs, in der Reihenfolge gelesen, in der sie gedacht sind.',
        en: 'Blogs that belong together, to be read in the order they were meant to be.',
        ro: 'Bloguri care merg împreună, de citit în ordinea gândită.',
        ru: 'Связанные между собой блоги — читайте в задуманном порядке.',
      },
    });
  }
  return steps;
}

/** Prezentarea paginii Reels (lista cu reels). */
export function getReelsTour(): TourStep[] {
  return [
    {
      target: '[data-tour="reels-sort"]',
      gesture: 'tap',
      title: { de: 'Sortieren', en: 'Sort', ro: 'Sortare', ru: 'Сортировка' },
      text: {
        de: 'Wähle, ob du die neuesten, die beliebtesten oder die ältesten Reels zuerst sehen möchtest.',
        en: 'Choose whether you want to see the newest, the most popular or the oldest reels first.',
        ro: 'Alege dacă vrei să vezi mai întâi cele mai noi, cele mai populare sau cele mai vechi reels.',
        ru: 'Выберите, какие reels показывать первыми: новые, популярные или старые.',
      },
    },
    {
      target: '[data-tour="reels-cats"]',
      gesture: 'swipe',
      optional: true,
      title: { de: 'Kategorien', en: 'Categories', ro: 'Categorii', ru: 'Категории' },
      text: {
        de: 'Wische nach links und rechts und tippe auf eine Kategorie, um nur diese Reels zu zeigen. Es sind dieselben Kategorien wie bei den Blogs.',
        en: 'Swipe left and right and tap a category to show only those reels. They are the same categories as for the blogs.',
        ro: 'Glisează la stânga și la dreapta și atinge o categorie ca să vezi doar reels-urile ei. Sunt aceleași categorii ca la bloguri.',
        ru: 'Листайте влево и вправо и нажмите на категорию, чтобы показать только её reels. Это те же категории, что и у блогов.',
      },
    },
    {
      target: '[data-tour="reels-tile"]',
      gesture: 'tap',
      title: { de: 'Reel öffnen', en: 'Open a reel', ro: 'Deschide un reel', ru: 'Открыть reel' },
      text: {
        de: 'Tippe auf ein Bild, um das Reel zu öffnen. Wische nach oben für das nächste, nach unten für das vorige. Mit dem X schließt du es. Das Reels-Symbol unten startet eine gemischte Auswahl.',
        en: 'Tap a picture to open the reel. Swipe up for the next one, down for the previous one. Close it with the X. The Reels icon at the bottom starts a shuffled selection.',
        ro: 'Atinge o imagine ca să deschizi reel-ul. Glisează în sus pentru următorul, în jos pentru precedentul. Îl închizi cu X. Iconița Reels de jos pornește o selecție amestecată.',
        ru: 'Нажмите на картинку, чтобы открыть reel. Проведите вверх — следующий, вниз — предыдущий. Закройте крестиком. Значок Reels внизу запускает случайную подборку.',
      },
    },
  ];
}

export function getBlogsTour(ui: Pick<UiSettings, 'miniPlayer' | 'queue' | 'miniPlayerSheet'>): TourStep[] {
  const mini = ui.miniPlayer !== 'off';
  const steps: TourStep[] = [
    {
      target: '[data-tour="cats"]',
      gesture: 'swipe',
      title: { de: 'Kategorien', en: 'Categories', ro: 'Categorii', ru: 'Категории' },
      text: {
        de: 'Wische nach links und rechts, um alle Kategorien zu sehen. Tippe auf eine Kategorie, um nur diese Blogs zu zeigen.',
        en: 'Swipe left and right to see all categories. Tap a category to show only those blogs.',
        ro: 'Glisează la stânga și la dreapta ca să vezi toate categoriile. Atinge o categorie ca să vezi doar blogurile ei.',
        ru: 'Листайте влево и вправо, чтобы увидеть все категории. Нажмите на категорию, чтобы показать только её блоги.',
      },
    },
    {
      target: '[data-tour="cards"]',
      gesture: 'swipe',
      title: { de: 'Blogs zum Durchwischen', en: 'Blogs to swipe through', ro: 'Bloguri de glisat', ru: 'Блоги для просмотра' },
      text: {
        de: 'Wische seitlich durch jede Reihe: empfohlene Blogs, die neuesten und, weiter unten, die Serien. Tippe auf ein Bild, um zu lesen.',
        en: 'Swipe sideways through each row: recommended blogs, the latest ones and, further down, the series. Tap a picture to read.',
        ro: 'Glisează lateral prin fiecare rând: bloguri recomandate, cele mai noi și, mai jos, serii. Atinge o imagine ca să citești.',
        ru: 'Листайте каждый ряд вбок: рекомендуемые, новые и ниже — серии. Нажмите на картинку, чтобы читать.',
      },
    },
  ];

  if (mini) {
    steps.push({
      target: '[data-tour="mini-player"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Der kleine Player', en: 'The mini player', ro: 'Playerul mic', ru: 'Мини-плеер' },
      text: join(
        {
          de: 'Solange etwas läuft, bleibt dieser Player unten, auch wenn du die Seite wechselst. Mit dem X schließt du ihn.',
          en: 'While something plays, this player stays at the bottom, even when you change pages. Close it with the X.',
          ro: 'Cât timp rulează ceva, acest player rămâne jos, chiar dacă schimbi pagina. Îl închizi cu X.',
          ru: 'Пока что-то играет, этот плеер остаётся внизу, даже при смене страницы. Закройте его крестиком.',
        },
        {
          de: 'Tippe darauf: die laufende Liste, Weiter und Zurück (gedrückt halten spult), Zufall, Wiederholen und weitere Blogs.',
          en: 'Tap it: the running list, next and previous (hold to seek), shuffle, repeat and more blogs.',
          ro: 'Atinge-l: lista care rulează, înainte și înapoi (ține apăsat ca să derulezi), aleatoriu, repetare și alte bloguri.',
          ru: 'Нажмите на него: текущий список, «далее» и «назад» (удерживайте для перемотки), вперемешку, повтор и другие блоги.',
        },
      ),
    });
  }

  steps.push(
    {
      target: '[data-tour="archive"]',
      gesture: 'tap',
      title: { de: 'Archiv', en: 'Archive', ro: 'Arhivă', ru: 'Архив' },
      text: {
        de: 'Hier findest du alle Blogs, geordnet nach Jahr und Monat.',
        en: 'Here you find all blogs, sorted by year and month.',
        ro: 'Aici găsești toate blogurile, aranjate pe ani și luni.',
        ru: 'Здесь все блоги, по годам и месяцам.',
      },
    },
    {
      target: '[data-tour="series"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Serien', en: 'Series', ro: 'Serii', ru: 'Серии' },
      text: {
        de: 'Zusammengehörige Blogs, in der Reihenfolge gelesen, in der sie gedacht sind.',
        en: 'Blogs that belong together, to be read in the order they were meant to be.',
        ro: 'Bloguri care merg împreună, de citit în ordinea gândită.',
        ru: 'Связанные между собой блоги — читайте в задуманном порядке.',
      },
    },
  );
  return steps;
}

export function getArticleTour(ui: Pick<UiSettings, 'miniPlayer' | 'queue' | 'miniPlayerSheet' | 'hideInlinePlayer'>): TourStep[] {
  const mini = ui.miniPlayer !== 'off';
  const modern = mini && ui.miniPlayerSheet !== 'classic';

  const listenText = join(
    mini && {
      de: '„Jetzt hören“ startet die Stimme im kleinen Player unten. Er bleibt, auch wenn du die Seite wechselst.',
      en: '“Listen now” starts the voice in the mini player at the bottom. It stays when you change pages.',
      ro: '„Ascultă acum” pornește vocea în playerul mic de jos. Rămâne, chiar dacă schimbi pagina.',
      ru: '«Слушать» запускает голос в мини-плеере внизу. Он остаётся при смене страницы.',
    },
    ui.queue && {
      de: '„In die Hörliste“ merkt den Artikel für später vor: danach spielt der nächste von selbst.',
      en: '“Add to the listening list” queues the article for later: the next one then plays by itself.',
      ro: '„În lista de ascultare” pune articolul la coadă: apoi pornește singur următorul.',
      ru: '«В список» ставит статью в очередь: следующая включится сама.',
    },
    modern && {
      de: 'Im Player wechselt Weiter/Zurück den Blog; gedrückt halten spult.',
      en: 'In the player, Next/Previous changes the blog; hold to seek.',
      ro: 'În player, Înainte/Înapoi schimbă blogul; ține apăsat ca să derulezi.',
      ru: 'В плеере «Далее/Назад» меняет блог; удерживайте для перемотки.',
    },
  );

  const steps: TourStep[] = [
    {
      target: '[data-tour="art-play-blog"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Blog abspielen', en: 'Play blog', ro: 'Redă blogul', ru: 'Слушать блог' },
      text: {
        de: 'Der Text läuft im Takt der Stimme mit, wie ein Lied zum Mitlesen. Mit dem X oben rechts schließt du ihn. Solange er offen ist, ruht der kleine Player.',
        en: 'The text follows the voice word by word, like a song you can read along. Close it with the X at the top right. While it is open, the mini player rests.',
        ro: 'Textul curge odată cu vocea, cuvânt cu cuvânt. Îl închizi cu X-ul din dreapta sus. Cât e deschis, playerul mic stă pe pauză.',
        ru: 'Текст идёт вместе с голосом, слово за словом. Закройте его крестиком справа вверху. Пока он открыт, мини-плеер на паузе.',
      },
    },
    {
      target: '[data-tour="art-read"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Als gelesen markieren', en: 'Mark as read', ro: 'Marchează ca citit', ru: 'Отметить как прочитанное' },
      text: {
        de: 'Tippe hier, wenn du den Artikel gelesen hast. In den Listen bekommt er dann ein Häkchen. Du kannst es jederzeit wieder entfernen.',
        en: 'Tap here once you have read the article. It then gets a check mark in the lists. You can remove it at any time.',
        ro: 'Atinge aici după ce ai citit articolul. În liste va primi o bifă. O poți scoate oricând.',
        ru: 'Нажмите здесь, когда прочитаете статью. В списках у неё появится галочка. Её можно убрать в любой момент.',
      },
    },
    {
      target: '[data-tour="art-font"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Schriftgröße', en: 'Text size', ro: 'Mărimea textului', ru: 'Размер текста' },
      text: {
        de: 'Mit − und + machst du den Text kleiner oder größer. Tippe auf die Prozentzahl, um zur Normalgröße zurückzukehren.',
        en: 'Use − and + to make the text smaller or larger. Tap the percentage to return to the normal size.',
        ro: 'Cu − și + faci textul mai mic sau mai mare. Atinge procentul ca să revii la mărimea normală.',
        ru: 'Кнопками − и + текст становится меньше или больше. Нажмите на процент, чтобы вернуть обычный размер.',
      },
    },
    {
      target: '[data-tour="art-pdf"]',
      gesture: 'tap',
      title: { de: 'PDF', en: 'PDF', ro: 'PDF', ru: 'PDF' },
      text: {
        de: 'Speichert den Artikel als PDF, zum Aufbewahren oder Ausdrucken.',
        en: 'Saves the article as a PDF, to keep or to print.',
        ro: 'Salvează articolul ca PDF, ca să-l păstrezi sau să-l printezi.',
        ru: 'Сохраняет статью в PDF, чтобы сохранить или распечатать.',
      },
    },
    {
      target: '[data-tour="art-evening"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Abendmodus', en: 'Evening mode', ro: 'Modul de seară', ru: 'Вечерний режим' },
      text: {
        de: 'Warme, augenschonende Farben für das Lesen am Abend. Tippe erneut, um ihn auszuschalten.',
        en: 'Warm, eye-friendly colors for reading in the evening. Tap again to switch it off.',
        ro: 'Culori calde, blânde cu ochii, pentru lectura de seară. Atinge din nou ca să-l oprești.',
        ru: 'Тёплые цвета, щадящие глаза, для вечернего чтения. Нажмите ещё раз, чтобы выключить.',
      },
    },
    {
      target: '[data-tour="art-focus"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Fokus', en: 'Focus', ro: 'Focus', ru: 'Фокус' },
      text: {
        de: 'Blendet alles außer dem Text aus, damit du ungestört liest. Tippe erneut, um zurückzukehren.',
        en: 'Hides everything but the text so you can read undisturbed. Tap again to return.',
        ro: 'Ascunde tot, în afară de text, ca să citești fără distragere. Atinge din nou ca să revii.',
        ru: 'Скрывает всё, кроме текста, чтобы читать без отвлечений. Нажмите ещё раз, чтобы вернуться.',
      },
    },
  ];

  if (!(ui.hideInlinePlayer && mini)) {
    steps.push({
      target: '[data-tour="art-tts"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Vorlesen', en: 'Read aloud', ro: 'Ascultare', ru: 'Прослушивание' },
      text: {
        de: 'Play liest den Artikel vor. Mit dem Balken springst du zu einer Stelle, mit 1x änderst du die Geschwindigkeit.',
        en: 'Play reads the article aloud. Drag the bar to jump to a spot; 1x changes the speed.',
        ro: 'Play citește articolul cu voce tare. Cu bara sari la un loc anume, iar 1x schimbă viteza.',
        ru: 'Play читает статью вслух. Полоса — перемотка, 1x — скорость.',
      },
    });
  }

  if (mini || ui.queue) {
    steps.push({
      target: '[data-tour="listen-buttons"]',
      gesture: 'tap',
      optional: true,
      title: {
        de: ui.queue && mini ? 'Jetzt hören und Hörliste' : mini ? 'Jetzt hören' : 'Hörliste',
        en: ui.queue && mini ? 'Listen now and list' : mini ? 'Listen now' : 'Listening list',
        ro: ui.queue && mini ? 'Ascultă acum și listă' : mini ? 'Ascultă acum' : 'Lista de ascultare',
        ru: ui.queue && mini ? 'Слушать и список' : mini ? 'Слушать' : 'Список прослушивания',
      },
      text: listenText,
    });
  }

  steps.push(
    {
      target: '[data-tour="art-text"]',
      gesture: 'scroll',
      optional: true,
      title: { de: 'Lesen und scrollen', en: 'Read and scroll', ro: 'Citește și derulează', ru: 'Читайте и листайте' },
      text: {
        de: 'Wische nach oben, um weiterzulesen.',
        en: 'Swipe up to keep reading.',
        ro: 'Glisează în sus ca să continui lectura.',
        ru: 'Проведите вверх, чтобы читать дальше.',
      },
    },
    {
      target: '[data-back-to-top]',
      gesture: 'tap',
      late: true,
      scrollDown: 560,
      title: { de: 'Nach oben', en: 'Back to top', ro: 'Înapoi sus', ru: 'Наверх' },
      text: {
        de: 'Dieser Pfeil unten rechts bringt dich mit einem Tipp zurück an den Anfang des Artikels.',
        en: 'This arrow at the bottom right takes you back to the start of the article with one tap.',
        ro: 'Această săgeată din dreapta jos te duce înapoi la începutul articolului, dintr-o atingere.',
        ru: 'Эта стрелка справа внизу возвращает к началу статьи одним нажатием.',
      },
    },
    {
      target: '[data-tour="art-mp3"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'MP3 herunterladen', en: 'Download MP3', ro: 'Descarcă MP3', ru: 'Скачать MP3' },
      text: {
        de: 'Speichert die Stimme dieses Artikels als MP3-Datei (nur für Admins sichtbar).',
        en: 'Saves the voice of this article as an MP3 file (visible to admins only).',
        ro: 'Salvează vocea acestui articol ca fișier MP3 (vizibil doar pentru admin).',
        ru: 'Сохраняет голос статьи как MP3-файл (виден только админам).',
      },
    },
    {
      target: '[data-tour="art-share"]',
      gesture: 'tap',
      optional: true,
      title: { de: 'Teilen', en: 'Share', ro: 'Distribuie', ru: 'Поделиться' },
      text: {
        de: 'Teile den Artikel über WhatsApp, Telegram, E-Mail und mehr, oder kopiere den Link.',
        en: 'Share the article via WhatsApp, Telegram, email and more, or copy the link.',
        ro: 'Distribuie articolul pe WhatsApp, Telegram, e-mail și altele, sau copiază linkul.',
        ru: 'Поделитесь статьёй в WhatsApp, Telegram, по почте и не только или скопируйте ссылку.',
      },
    },
  );
  return steps;
}
