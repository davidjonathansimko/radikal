// Pasul 2911000 — textele paginii „Reels" (lista cu reels, ca la YouTube Shorts).
// Stau aici ca sa poata fi editate din Setari -> Pagini (vezi pageDefaults.ts).

type Lang = 'ro' | 'de' | 'en' | 'ru';
type Texts = Record<Lang, Record<string, string>>;

export const REELS_TEXTS: Texts = {
  de: {
    heading: 'Reels',
    sortNew: 'Neueste',
    sortPopular: 'Beliebt',
    sortOld: 'Älteste',
    all: 'Alle',
    categories: 'Kategorien',
    empty: 'Hier gibt es noch keine Reels.',
    emptyCategory: 'In dieser Kategorie gibt es noch keine Reels.',
    loading: 'Wird geladen …',
    more: 'Weitere laden',
    home: 'Zurück zur Startseite',
    open: 'Reel öffnen',
  },
  en: {
    heading: 'Reels',
    sortNew: 'Newest',
    sortPopular: 'Popular',
    sortOld: 'Oldest',
    all: 'All',
    categories: 'Categories',
    empty: 'There are no reels here yet.',
    emptyCategory: 'There are no reels in this category yet.',
    loading: 'Loading …',
    more: 'Load more',
    home: 'Back to home',
    open: 'Open reel',
  },
  ro: {
    heading: 'Reels',
    sortNew: 'Cele mai noi',
    sortPopular: 'Populare',
    sortOld: 'Cele mai vechi',
    all: 'Toate',
    categories: 'Categorii',
    empty: 'Încă nu există reels aici.',
    emptyCategory: 'Încă nu există reels în această categorie.',
    loading: 'Se încarcă …',
    more: 'Încarcă mai multe',
    home: 'Înapoi la pagina principală',
    open: 'Deschide reel-ul',
  },
  ru: {
    heading: 'Reels',
    sortNew: 'Новые',
    sortPopular: 'Популярные',
    sortOld: 'Старые',
    all: 'Все',
    categories: 'Категории',
    empty: 'Здесь пока нет reels.',
    emptyCategory: 'В этой категории пока нет reels.',
    loading: 'Загрузка …',
    more: 'Загрузить ещё',
    home: 'На главную',
    open: 'Открыть reel',
  },
};
