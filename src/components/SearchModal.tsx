// Search Modal Component / Such-Modal-Komponente / Componenta Modal Căutare
// Full-text search with instant results and keyboard navigation
// Volltextsuche mit sofortigen Ergebnissen und Tastaturnavigation
// Căutare full-text cu rezultate instantanee și navigare cu tastatura

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useLanguage } from '@/hooks/useLanguage';
import { useTranslation } from '@/hooks/useTranslation';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { FaSearch, FaTimes, FaSpinner, FaClock, FaFire, FaArrowRight, FaPlay } from 'react-icons/fa';
import Image from 'next/image';
import { createClient } from '@/lib/supabase';
import CategoryPicker from '@/components/CategoryPicker';
import { fetchCategories, categoryName, type Category } from '@/lib/categories';
import { useUiSettings } from '@/lib/uiSettings';
import { hub } from '@/lib/audioHub';
import { testimonyTrack } from '@/lib/testimonyCatalog';
import { useBlogSeries, useSeriesTitle } from '@/lib/blogSeries';
import { fetchEnabledPages } from '@/lib/pageSettings';
import { CONTENT_KINDS } from '@/lib/contentKinds';

// Pasul A1: folosim clientul Supabase SINGLETON (evită "Multiple GoTrueClient instances detected")
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient() : null;

// Translations / Übersetzungen
const translations = {
  de: {
    placeholder: 'Blogs durchsuchen...',
    noResults: 'Keine Ergebnisse gefunden',
    searching: 'Suche...',
    recentSearches: 'Letzte Suchen',
    popularPosts: 'Beliebte Beiträge',
    clearHistory: 'Verlauf löschen',
    pressEsc: 'ESC zum Schließen',
    tapToClose: 'Tippe außerhalb um zu schließen',
    typeToSearch: 'Tippe um zu suchen',
    resultsFor: 'Ergebnisse für',
    viewAll: 'Alle anzeigen'
  },
  en: {
    placeholder: 'Search blogs...',
    noResults: 'No results found',
    searching: 'Searching...',
    recentSearches: 'Recent Searches',
    popularPosts: 'Popular Posts',
    clearHistory: 'Clear history',
    pressEsc: 'Press ESC to close',
    tapToClose: 'Tap outside to close',
    typeToSearch: 'Type to search',
    resultsFor: 'Results for',
    viewAll: 'View all'
  },
  ro: {
    placeholder: 'Caută bloguri...',
    noResults: 'Niciun rezultat găsit',
    searching: 'Se caută...',
    recentSearches: 'Căutări recente',
    popularPosts: 'Postări populare',
    clearHistory: 'Șterge istoricul',
    pressEsc: 'Apasă ESC pentru a închide',
    tapToClose: 'Apasă pe ecran pentru a ieși',
    typeToSearch: 'Scrie pentru a căuta',
    resultsFor: 'Rezultate pentru',
    viewAll: 'Vezi toate'
  },
  ru: {
    placeholder: 'Поиск блогов...',
    noResults: 'Результатов не найдено',
    searching: 'Поиск...',
    recentSearches: 'Недавние поиски',
    popularPosts: 'Популярные посты',
    clearHistory: 'Очистить историю',
    pressEsc: 'Нажмите ESC чтобы закрыть',
    tapToClose: 'Нажмите на экран чтобы выйти',
    typeToSearch: 'Введите для поиска',
    resultsFor: 'Результаты для',
    viewAll: 'Показать все'
  }
};

interface SearchResult {
  id: string;
  title: string;
  title_de?: string;
  title_en?: string;
  title_ro?: string;
  title_ru?: string;
  excerpt: string;
  excerpt_de?: string;
  excerpt_en?: string;
  excerpt_ro?: string;
  excerpt_ru?: string;
  image_url?: string;
  created_at: string;
  tags?: string;
  slug?: string;
  highlightedTitle?: string;
  highlightedExcerpt?: string;
  relevanceScore?: number;
}

/**
 * Pasul 0809001 — cerem TOATE limbile, nu doar engleza.
 * Inainte lipseau `title_de` si `title_ru`, asa ca un cititor pe germana
 * vedea titlurile in romana.
 */
const POST_COLUMNS =
  'id, title, title_de, title_en, title_ro, title_ru, excerpt, excerpt_de, excerpt_en, excerpt_ro, excerpt_ru, image_url, created_at, slug';

/** Din ce tabel citim pentru fila aleasa. */
function tableForScope(scope: string): string {
  return scope === 'blogs' ? 'blog_posts' : scope === 'marturii' ? 'testimonies' : 'content_items';
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Fragmentul din text in jurul cuvantului cautat (HTML sigur: textul e escapat, doar cuvantul primeste <mark>). */
export function snippetAround(html: string, term: string): string | null {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const q = term.trim();
  if (!text || q.length < 2) return null;
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0) return null;
  const from = Math.max(0, at - 55);
  const to = Math.min(text.length, at + q.length + 75);
  const before = escapeHtml(text.slice(from, at));
  const hit = escapeHtml(text.slice(at, at + q.length));
  const after = escapeHtml(text.slice(at + q.length, to));
  return `${from > 0 ? '…' : ''}${before}<mark class="rounded bg-yellow-200/70 px-0.5 text-inherit dark:bg-yellow-300/30">${hit}</mark>${after}${to < text.length ? '…' : ''}`;
}

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const { language } = useLanguage();
  const uiSettings = useUiSettings();
  const searchSeries = useBlogSeries();
  const searchSeriesTitle = useSeriesTitle(searchSeries, language);
  const { translateBatch } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const t = translations[language as keyof typeof translations] || translations.de;

  // ------------------------------------------------------------------
  // Pasul 2608006 — UNDE cautam: in bloguri sau in marturii.
  // Daca esti deja in zona Marturii, cautarea porneste acolo. Din orice alt
  // loc porneste in bloguri, dar poti comuta oricand din cele doua butoane.
  // ------------------------------------------------------------------
  const inMarturii = Boolean(pathname?.startsWith('/marturii'));
  const inAndacht = Boolean(pathname?.startsWith('/andacht'));
  const inCopii = Boolean(pathname?.startsWith('/copii'));
  type Scope = 'blogs' | 'marturii' | 'andacht' | 'copii';
  const homeScope: Scope = inMarturii ? 'marturii' : inAndacht ? 'andacht' : inCopii ? 'copii' : 'blogs';
  const [scope, setScope] = useState<Scope>(homeScope);

  // Pasul 2210007 — Andacht si Pentru copii apar ca file doar cand sunt pornite.
  const [enabledPages, setEnabledPages] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    fetchEnabledPages().then((s) => alive && setEnabledPages(s));
    return () => {
      alive = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) setScope(homeScope);
  }, [isOpen, homeScope]);
  const scopeLabels: Record<Scope, string> = {
    blogs: language === 'de' ? 'Blogs' : language === 'en' ? 'Blogs' : language === 'ro' ? 'Bloguri' : 'Блоги',
    marturii:
      language === 'de' ? 'Zeugnisse' : language === 'en' ? 'Testimonies' : language === 'ro' ? 'Mărturii' : 'Свидетельства',
    andacht: CONTENT_KINDS.andacht.title[language] ?? CONTENT_KINDS.andacht.title.de,
    copii: CONTENT_KINDS.copii.title[language] ?? CONTENT_KINDS.copii.title.de,
  };
  // Pe paginile Blogs / Zeugnisse / Andacht / Copii cauti doar in ele; in rest, in toate.
  const scopedPage = inMarturii || inAndacht || inCopii || Boolean(pathname?.startsWith('/blogs'));
  const scopes: Scope[] = scopedPage
    ? [homeScope]
    : [
        'blogs',
        'marturii',
        ...((['andacht', 'copii'] as const).filter((k) => enabledPages.has(k)) as Scope[]),
      ];

  const placeholder =
    scope === 'marturii'
      ? language === 'de'
        ? 'Zeugnisse durchsuchen...'
        : language === 'en'
          ? 'Search testimonies...'
          : language === 'ro'
            ? 'Caută mărturii...'
            : 'Поиск свидетельств...'
      : scope === 'blogs'
        ? t.placeholder
        : `${scopeLabels[scope]} …`;
  
  // State / Zustand
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [translatedTitles, setTranslatedTitles] = useState<Map<string, string>>(new Map());
  const [translatedExcerpts, setTranslatedExcerpts] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // ------------------------------------------------------------------
  // Pasul A17 — CATEGORII in cautare.
  //
  // Cum a fost cerut: intai vezi categoriile (familie, casnicie, parinti…),
  // bifezi una sau MAI MULTE, si atunci vezi doar blogurile din ele.
  // Cand nu ai scris nimic, se arata doar primele 4 categorii; cum incepi
  // sa scrii in casuta lor, se filtreaza toate.
  // ------------------------------------------------------------------
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  /** Blogurile gasite DOAR dupa categorie (fara text de cautat) */
  const [catResults, setCatResults] = useState<SearchResult[]>([]);
  
  // Refs / Referenzen
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const scrollPositionRef = useRef<number>(0);
  // Pasul 21082026 — accesibilitate: focus trap + revenirea focusului
  const dialogRef = useRef<HTMLDivElement>(null);

  // Blocam scroll-ul paginii cand modalul e deschis.
  // Folosim hook-ul CENTRAL (acelasi in toata aplicatia) — evita duplicarea
  // pe html + body care se bateau cap in cap si lasau pagina sa "curga".
  useBodyScrollLock(isOpen);
  useFocusTrap(dialogRef, isOpen);

  // Translate results when language changes or results change
  // Ergebnisse übersetzen wenn Sprache oder Ergebnisse sich ändern
  /**
   * Ce se arata in lista, dupa regula simpla:
   *  - ai scris ceva  → rezultatele cautarii;
   *  - n-ai scris dar ai bifat categorii → blogurile acelor categorii.
   */
  const shownResults = query.length >= 2 ? results : catResults;

  useEffect(() => {
    const translateResults = async () => {
      // Pasul 0809001 — traducem CE SE VEDE. Înainte traduceam doar
      // rezultatele căutării, iar blogurile alese după categorie rămâneau
      // în română pentru un cititor pe germană.
      const list = shownResults;
      if (list.length === 0 || language === 'ro') {
        // Romanian is the original language, no translation needed
        setTranslatedTitles(new Map());
        setTranslatedExcerpts(new Map());
        return;
      }

      try {
        const titles = list.map(r => r.title);
        const excerpts = list.map(r => r.excerpt);
        
        const [translatedTitlesList, translatedExcerptsList] = await Promise.all([
          translateBatch(titles, language),
          translateBatch(excerpts, language)
        ]);
        
        const newTitles = new Map<string, string>();
        const newExcerpts = new Map<string, string>();
        
        list.forEach((result, index) => {
          newTitles.set(result.id, translatedTitlesList[index] || result.title);
          newExcerpts.set(result.id, translatedExcerptsList[index] || result.excerpt);
        });
        
        setTranslatedTitles(newTitles);
        setTranslatedExcerpts(newExcerpts);
      } catch (error) {
        console.error('Failed to translate search results:', error);
      }
    };

    translateResults();
  }, [shownResults, language, translateBatch]);

  // Load recent searches from localStorage / Letzte Suchen aus localStorage laden
  useEffect(() => {
    const saved = localStorage.getItem('radikal-recent-searches');
    if (saved) {
      setRecentSearches(JSON.parse(saved).slice(0, 5));
    }
  }, []);

  // Focus input when modal opens / Input fokussieren wenn Modal öffnet
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Add blur effect to page content when modal is open
  // Blur-Effekt auf Seiteninhalt hinzufügen wenn Modal geöffnet ist
  // Adaugă efect de blur pe conținutul paginii când modal-ul e deschis
  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('search-modal-open');
    } else {
      document.body.classList.remove('search-modal-open');
    }
    return () => {
      document.body.classList.remove('search-modal-open');
    };
  }, [isOpen]);

  // Handle keyboard navigation / Tastaturnavigation handhaben
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(prev => Math.min(prev + 1, results.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(prev => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          if (results[selectedIndex]) {
            handleResultClick(results[selectedIndex]);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, results, selectedIndex, onClose]);

  // Search function with debounce / Suchfunktion mit Debounce
  const performSearch = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < 2) {
      setResults([]);
      return;
    }

    setLoading(true);
    try {
      // ---------------------------------------------------------------
      // Pasul 2608006 — MĂRTURII. Căutăm direct în tabelul lor, în textul
      // original ȘI în traducerile scrise de tine, ca „viu" să fie găsit
      // indiferent de limba în care ai scris mărturia.
      // ---------------------------------------------------------------
      if (scope !== 'blogs') {
        if (!supabase) {
          setResults([]);
          setLoading(false);
          return;
        }
        const term = searchQuery.trim().toLowerCase().replace(/[%_]/g, '\\$&');
        const fields = ['title', 'excerpt', 'content'];
        const langs = ['', '_ro', '_de', '_en', '_ru'];
        const conditions = fields
          .flatMap((f) => langs.map((l) => `${f}${l}.ilike.%${term}%`))
          .join(',');

        let finder = supabase
          .from(scope === 'marturii' ? 'testimonies' : 'content_items')
          .select(
            `id, title, title_de, title_en, title_ro, title_ru, excerpt, excerpt_de, excerpt_en, excerpt_ro, excerpt_ru, image_url, created_at, slug${uiSettings.searchPlay && scope === 'marturii' ? ', content' : ''}`,
          )
          .eq('published', true);
        if (scope !== 'marturii') finder = finder.eq('kind', scope);
        const { data: found, error: findErr } = await finder
          .or(conditions)
          .order('created_at', { ascending: false })
          .limit(8);

        // Cu „cautare in text": fragmentul din mărturie unde s-a gasit cuvantul (scos de ghilimele HTML, cu cuvantul scos in evidenta).
        const rows = !findErr && found ? (found as unknown as (SearchResult & { content?: string })[]) : [];
        setResults(
          rows.map((r) => {
            if (!uiSettings.searchPlay || scope !== 'marturii' || !r.content) return r;
            const { content, ...rest } = r;
            return { ...rest, highlightedExcerpt: snippetAround(content, searchQuery) ?? undefined };
          }),
        );
        setSelectedIndex(0);
        setLoading(false);
        return;
      }

      // Try API first
      const response = await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}&lang=${language}&limit=8`);
      const data = await response.json();
      
      if (data.success && data.results && data.results.length > 0) {
        setResults(data.results);
        setSelectedIndex(0);
        setLoading(false);
        return;
      }
      
      // Fallback: Direct Supabase search if API fails or returns no results
      // Search in ALL language fields with fuzzy matching
      if (supabase) {
        console.log('Using direct Supabase search fallback - fuzzy search');
        const searchTerm = searchQuery.trim().toLowerCase().replace(/[%_]/g, '\\$&');

        // Pasul 0809001 — doar ce contine cu adevarat ce ai scris.
        // Inainte cautam si „Ar” cand scriai „Arb”, si de acolo veneau
        // rezultatele care n-aveau nicio legatura.
        const fields = ['title', 'title_de', 'title_en', 'title_ru', 'excerpt', 'excerpt_de', 'excerpt_en', 'excerpt_ru'];
        const fuzzyConditions = fields.map((f) => `${f}.ilike.%${searchTerm}%`).join(',');
        
        // Search in all available language fields with fuzzy matching
        const { data: posts, error } = await supabase
          .from('blog_posts')
          .select(POST_COLUMNS)
          .eq('published', true)
          .or(fuzzyConditions)
          .order('created_at', { ascending: false })
          .limit(8);
        
        if (!error && posts && posts.length > 0) {
          setResults(posts as SearchResult[]);
          setSelectedIndex(0);
          setLoading(false);
          return;
        }
        
        // Also try searching in translation_cache for non-Romanian languages
        if (language !== 'ro') {
          for (const fuzzyTerm of [searchTerm]) {
            const { data: translations } = await supabase
              .from('translation_cache')
              .select('original_text')
              .eq('target_lang', language)
              .ilike('translated_text', `%${fuzzyTerm}%`)
              .limit(5);
            
            if (translations && translations.length > 0) {
              // Found matching translations, now find the original posts
              for (const t of translations) {
                const origSnippet = t.original_text.substring(0, 50).replace(/[%_]/g, '\\$&');
                const { data: matchedPosts } = await supabase
                  .from('blog_posts')
                  .select(POST_COLUMNS)
                  .eq('published', true)
                  .or(`title.ilike.%${origSnippet}%,excerpt.ilike.%${origSnippet}%`)
                  .limit(3);
                
                if (matchedPosts && matchedPosts.length > 0) {
                  setResults(matchedPosts as SearchResult[]);
                  setSelectedIndex(0);
                  setLoading(false);
                  return;
                }
              }
            }
          }
        }
        
        if (error) {
          console.error('Supabase search error:', error.message || JSON.stringify(error));
        }
      }
      
      // No results found
      setResults([]);
    } catch (error) {
      console.error('Search fetch error:', error);
      
      // Fallback on error: try direct Supabase with fuzzy search
      if (supabase) {
        try {
          const searchTerm = searchQuery.trim().toLowerCase().replace(/[%_]/g, '\\$&');

          const fields = ['title', 'title_de', 'title_en', 'title_ru', 'excerpt', 'excerpt_de', 'excerpt_en', 'excerpt_ru'];
          const fuzzyConditions = fields.map((f) => `${f}.ilike.%${searchTerm}%`).join(',');
          
          const { data: posts } = await supabase
            .from('blog_posts')
            .select('id, title, title_en, excerpt, excerpt_en, image_url, created_at, slug')
            .eq('published', true)
            .or(fuzzyConditions)
            .order('created_at', { ascending: false })
            .limit(8);
          
          if (posts && posts.length > 0) {
            setResults(posts as SearchResult[]);
            setSelectedIndex(0);
            setLoading(false);
            return;
          }
        } catch (e) {
          console.error('Supabase fallback error:', e);
        }
      }
      
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [language, scope, uiSettings.searchPlay]);

  // ------------------------------------------------------------------
  // Pasul A17 — incarcam categoriile o data, la deschiderea modalului.
  // Daca tabelul nu exista inca, lista ramane goala si sectiunea de
  // categorii pur si simplu nu apare — nimic nu se strica.
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!isOpen) return;
    void fetchCategories().then(setCategories);
  }, [isOpen]);

  // Blogurile din categoriile bifate (cand nu ai scris niciun cuvant).
  // `overlaps` = „are macar una dintre aceste categorii", exact ce trebuie
  // ca sa vezi laolalta si familie, si casnicie.
  useEffect(() => {
    if (!isOpen || selectedCats.length === 0 || !supabase) {
      setCatResults([]);
      return;
    }
    let alive = true;
    (async () => {
      let q = supabase
        .from(tableForScope(scope))
        .select(POST_COLUMNS)
        .eq('published', true)
        .overlaps('category_ids', selectedCats);
      if (scope === 'andacht' || scope === 'copii') q = q.eq('kind', scope);
      const { data, error } = await q.order('created_at', { ascending: false }).limit(30);

      if (!alive) return;
      setCatResults(error ? [] : ((data ?? []) as SearchResult[]));
    })();
    return () => { alive = false; };
  }, [isOpen, selectedCats, scope]);

  // Pasul 2210011 — numaram cate texte are fiecare categorie in fila aleasa;
  // se arata doar categoriile care chiar au ceva.
  const [catCounts, setCatCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    setCatCounts(null);
    if (!isOpen || !supabase) return;
    let alive = true;
    (async () => {
      let q = supabase.from(tableForScope(scope)).select('category_ids').eq('published', true);
      if (scope === 'andacht' || scope === 'copii') q = q.eq('kind', scope);
      const { data, error } = await q.limit(5000);
      if (!alive || error || !data) return;
      const map: Record<string, number> = {};
      (data as { category_ids: string[] | null }[]).forEach((r) =>
        (r.category_ids ?? []).forEach((id) => {
          map[id] = (map[id] ?? 0) + 1;
        }),
      );
      setCatCounts(map);
    })();
    return () => { alive = false; };
  }, [isOpen, scope]);
  const visibleCategories = catCounts
    ? categories.filter((c) => (catCounts[c.id] ?? 0) > 0 || selectedCats.includes(c.id))
    : categories;

  // Pasul 0809001 — cand treci de la Blogs la Zeugnisse, lista veche pleacă.
  // Înainte rămâneau blogurile pe ecran și părea că mărturiile sunt bloguri.
  useEffect(() => {
    setResults([]);
    setSelectedIndex(0);
    setSelectedCats([]);
  }, [scope]);

  // Handle input change with debounce / Input-Änderung mit Debounce handhaben
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    
    // Debounce search / Suche drosseln
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    
    debounceRef.current = setTimeout(() => {
      performSearch(value);
    }, 300);
  };

  // Handle result click / Ergebnis-Klick handhaben
  const handleResultClick = (result: SearchResult) => {
    // Save to recent searches / In letzten Suchen speichern
    const newRecent = [query, ...recentSearches.filter(s => s !== query)].slice(0, 5);
    setRecentSearches(newRecent);
    localStorage.setItem('radikal-recent-searches', JSON.stringify(newRecent));
    
    // Navigate to post / Zum Post navigieren
    const slug = result.slug || result.id;
    router.push(
      scope === 'marturii'
        ? `/marturii/m/${slug}`
        : scope === 'blogs'
          ? `/blogs/${slug}`
          : `${CONTENT_KINDS[scope].itemPath}/${slug}`,
    );
    onClose();
  };

  // Clear search history / Suchverlauf löschen
  const clearHistory = () => {
    setRecentSearches([]);
    localStorage.removeItem('radikal-recent-searches');
  };

  // Get title based on language - use translated version if available
  // Titel basierend auf Sprache abrufen - übersetzte Version wenn verfügbar
  const getTitle = (result: SearchResult) => {
    // Traducerea scrisa de tine are intaietate.
    const written =
      language === 'de' ? result.title_de :
      language === 'en' ? result.title_en :
      language === 'ru' ? result.title_ru :
      result.title_ro;
    if (written && written.trim()) return written;

    // Apoi cea ceruta de la DeepL.
    const translatedTitle = translatedTitles.get(result.id);
    if (translatedTitle) return translatedTitle;

    return result.title;
  };

  // Get excerpt based on language - use translated version if available
  const getExcerpt = (result: SearchResult) => {
    const written =
      language === 'de' ? result.excerpt_de :
      language === 'en' ? result.excerpt_en :
      language === 'ru' ? result.excerpt_ru :
      result.excerpt_ro;
    if (written && written.trim()) return written;

    const translatedExcerpt = translatedExcerpts.get(result.id);
    if (translatedExcerpt) return translatedExcerpt;

    return result.excerpt;
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop / Hintergrund - clicking/touching closes modal */}
      {/* Full screen overlay that blocks all page interaction */}
      <div 
        className="fixed inset-0 bg-black/70 dark:bg-black/80 backdrop-blur-md z-[9998] animate-fadeIn cursor-pointer"
        style={{ 
          backdropFilter: 'blur(8px) saturate(50%)',
          WebkitBackdropFilter: 'blur(8px) saturate(50%)'
        }}
        onClick={onClose}
        onTouchStart={(e) => { e.stopPropagation(); onClose(); }}
        onTouchEnd={(e) => { e.stopPropagation(); onClose(); }}
        onMouseDown={onClose}
      />
      
      {/* Modal container with margins like hamburger menu */}
      {/* Pasul 2108002: renuntam la clasa arbitrara cu env()+calc, care nu era
          generata corect de Tailwind si strica asezarea. Safe-area se aplica
          acum prin `style`, unde functioneaza garantat. */}
      <div 
        className="fixed inset-0 z-[9999] p-4 sm:p-6 pt-4 sm:pt-20 flex flex-col items-center justify-start"
        onClick={onClose}
        onTouchEnd={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div 
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Suche / Search"
          className="flex w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl bg-white/95 dark:bg-black/90 backdrop-blur-xl border border-gray-200 dark:border-white/10 shadow-2xl animate-slideUp"
          style={{ marginTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          onClick={e => e.stopPropagation()}
          onTouchEnd={e => e.stopPropagation()}
        >
          {/* Search input area / Sucheingabebereich */}
          <div className="relative flex-shrink-0">
            <FaSearch className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-white/40 text-lg sm:text-xl" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={handleInputChange}
              placeholder={placeholder}
              className="w-full bg-transparent px-12 sm:px-14 py-4 sm:py-5 text-base sm:text-lg text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/40 focus:outline-none border-b border-gray-200 dark:border-white/10"
            />
            {query && (
              <button
                onClick={() => { setQuery(''); setResults([]); }}
                className="absolute right-4 sm:right-5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-white/40 hover:text-gray-700 dark:hover:text-white transition-colors"
              >
                <FaTimes />
              </button>
            )}
          </div>

          {/* Results area / Ergebnisbereich */}
          <div ref={resultsRef} className="scrollbar-hide min-h-0 max-h-[60vh] overflow-y-auto overscroll-contain p-4" style={{ scrollbarWidth: 'none' }}>
            {/* Loading state / Ladezustand */}
            {loading && (
              <div className="flex items-center justify-center py-8">
                <FaSpinner className="animate-spin text-2xl text-blue-500 mr-3" />
                <span className="text-gray-500 dark:text-white/60">{t.searching}</span>
              </div>
            )}

            {/* Pasul 2608006 — UNDE cauți: în bloguri sau în mărturii. */}
            {scopes.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-2">
              {scopes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScope(s)}
                  className={`btn-solid rounded-full border px-4 py-1.5 text-sm transition-colors ${
                    scope === s
                      ? 'border-transparent bg-black text-white dark:bg-white dark:text-black'
                      : 'border-black/15 text-black/70 hover:bg-black/5 dark:border-white/15 dark:text-white/70 dark:hover:bg-white/10'
                  }`}
                >
                  {scopeLabels[s]}
                </button>
              ))}
            </div>
            )}

            {/* Pasul A17 — CATEGORII.
                Alegi întâi tema (familie, căsnicie, credință…), poți bifa
                mai multe deodată, apoi cauți în interiorul lor.
                Pasul 2608006: categoriile sunt ale blogurilor, deci apar
                doar când cauți în bloguri. */}
            {visibleCategories.length > 0 && (
              <div className="mb-5 rounded-xl border border-gray-200 dark:border-white/10 p-4 text-gray-800 dark:text-white">
                <p className="mb-3 text-sm text-gray-500 dark:text-white/40">
                  {language === 'de' ? 'Kategorien' :
                   language === 'en' ? 'Categories' :
                   language === 'ru' ? 'Категории' : 'Categorii'}
                </p>
                <CategoryPicker
                  categories={visibleCategories}
                  value={selectedCats}
                  onChange={setSelectedCats}
                  lang={language}
                  counts={catCounts ?? undefined}
                />
                {/* Pasul 2308006-C: textele („+ încă N", „Caută o categorie…",
                    „Șterge selecția") vin acum din `categoryUiText`, deci sunt
                    traduse automat. Inainte erau scrise fix in romana. */}
              </div>
            )}

            {/* Search results / Suchergebnisse */}
            {!loading && shownResults.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-gray-500 dark:text-white/40 px-2 mb-3">
                  {query.length >= 2
                    ? `${t.resultsFor} "${query}"`
                    : `${shownResults.length}`}
                </p>
                {shownResults.map((result, index) => (
                  <button
                    key={result.id}
                    onClick={() => handleResultClick(result)}
                    className={`w-full text-left p-4 rounded-xl transition-all duration-200 flex items-center gap-4 group ${
                      index === selectedIndex 
                        ? 'bg-gray-200 dark:bg-white/20' 
                        : 'hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {/* Image thumbnail / Bild-Miniaturansicht */}
                    {result.image_url && (
                      <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-gray-200 dark:bg-white/5">
                        <Image
                          src={result.image_url}
                          alt={getTitle(result)}
                          width={64}
                          height={64}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    
                    {/* Content / Inhalt */}
                    <div className="flex-1 min-w-0">
                      <h3 
                        className="font-semibold text-gray-900 dark:text-white text-sm sm:text-base leading-tight"
                        dangerouslySetInnerHTML={{ 
                          __html: result.highlightedTitle || getTitle(result) 
                        }}
                      />
                      <p 
                        className="text-sm text-gray-600 dark:text-white/60 line-clamp-1 mt-1"
                        dangerouslySetInnerHTML={{ 
                          __html: result.highlightedExcerpt || getExcerpt(result) 
                        }}
                      />
                      {result.tags && (
                        <div className="flex gap-2 mt-2">
                          {result.tags.split(',').slice(0, 3).map(tag => (
                            <span 
                              key={tag} 
                              className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300"
                            >
                              {tag.trim()}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    {/* „Asculta" direct din rezultat (doar la marturii, cand optiunea e pornita din admin) */}
                    {uiSettings.searchPlay && scope === 'marturii' && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={language === 'de' ? 'Anhören' : language === 'en' ? 'Listen' : language === 'ru' ? 'Слушать' : 'Ascultă'}
                        data-testid="search-play"
                        onClick={(e) => {
                          e.stopPropagation();
                          hub.requestExpand(); void hub.playBlog({ ...testimonyTrack({ slug: result.slug || result.id, title: result.title, image_url: result.image_url ?? null }), lang: language });
                          onClose();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            hub.requestExpand(); void hub.playBlog({ ...testimonyTrack({ slug: result.slug || result.id, title: result.title, image_url: result.image_url ?? null }), lang: language });
                            onClose();
                          }
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-400/60 text-gray-800 dark:border-white/30 dark:text-white"
                      >
                        <FaPlay className="h-3 w-3" />
                      </span>
                    )}

                    {/* Arrow / Pfeil */}
                    <FaArrowRight className="text-gray-300 dark:text-white/0 group-hover:text-gray-500 dark:group-hover:text-white/40 transition-all" />
                  </button>
                ))}
              </div>
            )}

            {/* No results / Keine Ergebnisse */}
            {!loading && query.length >= 2 && results.length === 0 && (
              <div className="text-center py-12">
                <div className="w-16 h-16 rounded-full bg-gray-200 dark:bg-white/5 flex items-center justify-center mx-auto mb-4">
                  <FaSearch className="text-2xl text-gray-400 dark:text-white/20" />
                </div>
                <p className="text-gray-600 dark:text-white/60">{t.noResults}</p>
                <p className="text-sm text-gray-500 dark:text-white/40 mt-1">&quot;{query}&quot;</p>
              </div>
            )}

            {/* Initial state with recent searches / Anfangszustand mit letzten Suchen */}
            {!loading && query.length < 2 && (
              <div className="space-y-6">
                {/* Recent searches / Letzte Suchen */}
                {recentSearches.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between px-2 mb-3">
                      <span className="text-sm text-gray-500 dark:text-white/40 flex items-center gap-2">
                        <FaClock />
                        {t.recentSearches}
                      </span>
                      <button
                        onClick={clearHistory}
                        className="text-xs text-gray-500 dark:text-white/40 hover:text-gray-700 dark:hover:text-white transition-colors"
                      >
                        {t.clearHistory}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((search, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            setQuery(search);
                            performSearch(search);
                          }}
                          className="px-4 py-2 rounded-full bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-white/80 text-sm hover:bg-gray-300 dark:hover:bg-white/20 transition-colors"
                        >
                          {search}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sugestii (pornite din admin): serii si categorii, ca sa cauti dintr-o atingere */}
                {uiSettings.searchSuggest && (() => {
                  const chips = [
                    ...(searchSeries ?? []).map((s) => searchSeriesTitle(s)),
                    ...categories.map((c) => categoryName(c, language)),
                  ].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 14);
                  if (chips.length === 0) return null;
                  return (
                    <div>
                      <p className="mb-3 px-2 text-sm text-gray-500 dark:text-white/40">
                        {language === 'de' ? 'Vorschläge' : language === 'ro' ? 'Sugestii' : language === 'ru' ? 'Подсказки' : 'Suggestions'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {chips.map((c) => (
                          <button
                            key={c}
                            onClick={() => {
                              setQuery(c);
                              performSearch(c);
                            }}
                            className="rounded-full border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-200 dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10"
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Hint / Hinweis */}
                <div className="text-center py-8">
                  <p className="text-gray-500 dark:text-white/40 text-sm">{t.typeToSearch}</p>
                </div>
              </div>
            )}
          </div>

          {/* Footer / Fußbereich - different on mobile vs desktop */}
          <div className="flex-shrink-0 border-t border-gray-200 dark:border-white/10 px-5 py-3">
            {/* Mobile: Simple tap to close message */}
            <div className="sm:hidden text-center">
              <span className="text-sm text-gray-500 dark:text-white/50">{t.tapToClose}</span>
            </div>
            {/* Desktop: Keyboard shortcuts */}
            <div className="hidden sm:flex items-center justify-between text-sm text-gray-500 dark:text-white/40">
              <div className="flex items-center gap-4">
                <kbd className="px-2 py-1 rounded bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-white/60 text-xs">↑↓</kbd>
                <span>Navigate</span>
                <kbd className="px-2 py-1 rounded bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-white/60 text-xs">Enter</kbd>
                <span>Select</span>
              </div>
              <span>{t.pressEsc}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Add styles for highlight / Stile für Hervorhebung hinzufügen */}
      <style jsx global>{`
        .dark mark {
          background: linear-gradient(to right, rgba(59, 130, 246, 0.4), rgba(139, 92, 246, 0.4));
          color: white;
          padding: 0 2px;
          border-radius: 2px;
        }
        mark {
          background: linear-gradient(to right, rgba(59, 130, 246, 0.3), rgba(139, 92, 246, 0.3));
          color: #1e293b;
          padding: 0 2px;
          border-radius: 2px;
        }
      `}</style>
    </>
  );
};

export default SearchModal;
