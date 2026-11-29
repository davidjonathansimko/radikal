// Main navigation component / Hauptnavigations-Komponente / Componentă navigare principală
// This creates the top navigation with logo, menu items, and language switcher
// Dies erstellt die obere Navigation mit Logo, Menüelementen und Sprachumschalter
// Aceasta creează navigarea superioară cu logo, elemente de meniu și comutator de limbă

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { useHaptic } from '@/hooks/useHaptic';
import { useStickyHeader } from '@/hooks/useStickyHeader';
import { useFeatureFlags } from '@/lib/featureFlags';
import { runLangFx } from '@/lib/glitchEffects';
import { useUiSettings } from '@/lib/uiSettings';
import { createClient } from '@/lib/supabase';
import { isAdminUser } from '@/lib/isAdmin';
import { fetchArchiveYears, type ArchiveYear } from '@/lib/archiveMonths';
import { fetchEnabledPages } from '@/lib/pageSettings';
import { CONTENT_KINDS } from '@/lib/contentKinds';
import { User } from '@supabase/supabase-js';
import { FaSun, FaMoon, FaSearch } from 'react-icons/fa';
// FaHeart + FaBookmark commented out - replaced by custom SVG / FaHeart + FaBookmark auskommentiert - ersetzt durch benutzerdefiniertes SVG
// import { FaHeart, FaBookmark } from 'react-icons/fa';
import SearchModal from '@/components/SearchModal';
import ReelsIcon from '@/components/ReelsIcon';
import WayTitle from '@/components/WayTitle';
import { MARTURII_ACTIVE_KEY } from '@/lib/marturiiSession';
import { installNavTracking, trackPath } from '@/lib/navHistory';
import UpLink from '@/components/content/UpLink';
import { useGuestMode, clearGuestMode, isGuestMode } from '@/hooks/useGuestMode';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useVersionText } from '@/lib/appVersion';
// Pasul 2308006-F — rubrica News apare doar cand e pornita si are continut
import { useNewsMenu, newsMenuLabel } from '@/hooks/useNewsMenu';
import dynamic from 'next/dynamic';

// PERFORMANTA: ReelsModal aduce cu el GSAP. Il incarcam DOAR cand
// utilizatorul apasa pe butonul Reels, ca sa nu ingreunam prima incarcare.
const ReelsModal = dynamic(() => import('@/components/ReelsModal'), { ssr: false });
const NotificationsModal = dynamic(() => import('@/components/NotificationsModal'), { ssr: false });

import { FlagDE, FlagGB, FlagRO, FlagRU, LanguageFlag } from '@/components/NavigationIcons';


export default function Navigation() {
  // Get current path for active link highlighting / Aktuellen Pfad für aktive Link-Hervorhebung abrufen / Obține calea curentă pentru evidențierea link-ului activ
  const pathname = usePathname();
  
  // Get language context / Sprachkontext abrufen / Obține contextul limbii
  const { language, setLanguage, t } = useLanguage();
  
  // Get theme context / Themenkontext abrufen / Obține contextul temei
  const { theme, toggleTheme } = useTheme();
  
  // Haptic feedback for mobile interactions / Haptisches Feedback für mobile Interaktionen / Feedback haptic pentru interacțiuni mobile
  const { tapLight, tapMedium } = useHaptic();
  
  // Pasul 1202025: Section progress indicator in top bar (homepage only)
  // Abschnitts-Fortschrittsanzeige in der oberen Leiste (nur Startseite)
  // Indicator progres secțiune în bara de sus (doar pagina principală)
  const isHomePage = pathname === '/';
  // Pasul 2202000: Blog reading progress pill in header (blog detail pages)
  const isBlogDetailPage = pathname.startsWith('/blogs/') && pathname !== '/blogs';
  const [blogReadProgress, setBlogReadProgress] = useState(0);
  const [remainingMin, setRemainingMin] = useState(0);
  const featureFlags = useFeatureFlags();
  const homeSections = useMemo(() => [
    { id: 'hero', title: { de: 'RADIKAL.', en: 'RADIKAL.', ro: 'RADIKAL.', ru: 'РАДИКАЛ.' } },
    { id: 'about', title: { de: 'Über', en: 'About', ro: 'Despre', ru: 'О нас' } },
    { id: 'blogs', title: { de: 'Blogs', en: 'Blogs', ro: 'Bloguri', ru: 'Блоги' } },
    { id: 'reels', title: { de: 'Reels', en: 'Reels', ro: 'Reels', ru: 'Reels' } },
    // Pasul 2708023 — pastila de sus rămânea la „Blogs" pe secțiunile noi,
    // pentru că nu le cunoștea deloc.
    { id: 'marturii', title: { de: 'Zeugnisse', en: 'Testimonies', ro: 'Mărturii', ru: 'Свидетельства' } },
    { id: 'andacht', title: { de: 'Tägliche Andacht', en: 'Daily Devotion', ro: 'Meditația zilnică', ru: 'Размышление' } },
    { id: 'copii', title: { de: 'Für Kinder', en: 'For Children', ro: 'Pentru copii', ru: 'Для детей' } },
    { id: 'verset', title: { de: 'Vers des Tages', en: 'Verse of the Day', ro: 'Versetul zilei', ru: 'Стих дня' } },
    { id: 'contact', title: { de: 'Kontakt', en: 'Contact', ro: 'Contact', ru: 'Контакт' } },
    { id: 'thankyou', title: { de: 'Segen', en: 'Blessing', ro: 'Binecuvântare', ru: 'Благословение' } },
  ], []);
  const { currentTitle, isScrolled: isSectionScrolled, progress: sectionProgress } = useStickyHeader(
    isHomePage ? homeSections : [],
    language
  );

  // Bara de jos (telefon): comportamentul la derulare vine din admin (vezi efectul de dupa `isArticlePage`).
  const uiSettings = useUiSettings();
  const [barState, setBarState] = useState<'shown' | 'hidden' | 'shrunk' | 'faded'>('shown');
  
  // User authentication state / Benutzer-Authentifizierungsstatus / Stare autentificare utilizator
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  // Pasul 2308006-F — se arata rubrica News in meniu?
  const newsMenu = useNewsMenu();
  
  // Mobile menu state / Mobile Menü-Status / Stare meniu mobil
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Search modal state / Such-Modal-Status / Stare modal căutare
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // Reels — modal tip YouTube Shorts / Reels modal
  const [isReelsOpen, setIsReelsOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const versionText = useVersionText(language);
  // Pasul 261026: o notificare despre un reel deschide direct reels (?reels=1)
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('reels') === '1') setIsReelsOpen(true);
    } catch { /* ignorat */ }
  }, []);
  // Modul vizitator / Guest mode / Gast-Modus
  const { isGuest } = useGuestMode();
  // Pasul 21082026 — preferinta pentru animatii reduse (implicit: nimic nu se schimba)
  const { preference: motionPref, setPreference: setMotionPref } = useReducedMotion();
  // Bara de sus si cea de jos apar si pentru vizitatori, nu doar pentru cei logati.
  // Altfel vizitatorul ramane blocat fara logo, meniu si butoane.
  // Pasul 2708022 — ecranele care trebuie să rămână curate.
  // Versetul zilei arată ca un reel: doar X și trimitere mai departe.
  // Cât timp rulează un verset de intro (Despre, Mărturii), la fel — pagina
  // pune singură clasa pe <body>, iar bara dispare până se termină.
  const [introActive, setIntroActive] = useState(false);
  useEffect(() => {
    const check = () => setIntroActive(document.body.classList.contains('intro-active'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const cleanScreen = pathname === '/verset' || introActive;

  // Paginile de intrare/înregistrare nu au meniu: acolo omul încă nu e nimeni.
  const isAuthPage = Boolean(pathname?.startsWith('/auth/'));

  // Pasul 0809004 — meniul apare DOAR pentru cine e înăuntru: cont sau
  // vizitator. „Nu știu încă" nu înseamnă „lasă-l să intre".
  const canSeeNav = (!!user || isGuest) && !cleanScreen && !isAuthPage;

  // Pasul 0809004 — CURĂȚENIE LA FIECARE PAGINĂ.
  // Ecranele care ascund meniul lasă în urmă clase și stiluri pe document.
  // Dacă rămân, meniul dispare pentru totdeauna și pagina pare înghețată.
  // Aici le ridicăm pe toate, la fiecare schimbare de pagină.
  useEffect(() => {
    const home = pathname === '/';
    const auth = Boolean(pathname?.startsWith('/auth/'));
    installNavTracking();
    if (pathname) trackPath(pathname);

    // Pasul 0809007 — cand ai plecat din zona Marturii, uitam ca ai fost acolo,
    // ca versetul de intrare sa apara din nou la urmatoarea venire. Inainte
    // treaba asta o facea un fisier de aranjament sub /marturii, care bloca
    // navigarea interna a intregii aplicatii.
    if (!pathname?.startsWith('/marturii')) {
      try {
        sessionStorage.removeItem(MARTURII_ACTIVE_KEY);
      } catch {
        /* filă privată */
      }
    }

    if (!home && !auth) {
      document.documentElement.classList.remove('radikal-hide-nav');
      document.body.classList.remove('modal-active');
    }
    if (pathname !== '/verset') {
      // Versetele de intro își pun singure clasa la loc, imediat.
      document.body.classList.remove('intro-active');
    }
    // Blocarea derulării lăsată în urmă de un modal închis brusc.
    if (document.body.style.position === 'fixed') {
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    }
  }, [pathname]);

  /**
   * Pasul 0809001 — TITLUL PAGINII, sus, între logo și meniu.
   * Rămâne acolo tot timpul cât ești în secțiunea aceea, ca să știi mereu unde
   * te afli. Gol = pagina principală, unde apare „Der Weg".
   */
  const pageTitle = (() => {
    if (!pathname) return '';
    if (pathname === '/blogs' || pathname.startsWith('/blogs/')) {
      return language === 'ro' ? 'Bloguri' : language === 'ru' ? 'Блоги' : 'Blogs';
    }
    if (pathname.startsWith('/marturii')) {
      return language === 'de' ? 'Zeugnisse'
        : language === 'en' ? 'Testimonies'
        : language === 'ro' ? 'Mărturii'
        : 'Свидетельства';
    }
    if (pathname.startsWith('/andacht')) {
      return language === 'de' ? 'Andacht'
        : language === 'en' ? 'Devotion'
        : language === 'ro' ? 'Meditație'
        : 'Размышление';
    }
    if (pathname.startsWith('/copii')) {
      return language === 'de' ? 'Für Kinder'
        : language === 'en' ? 'For Kids'
        : language === 'ro' ? 'Pentru copii'
        : 'Для детей';
    }
    if (pathname.startsWith('/about')) {
      return language === 'de' ? 'Über' : language === 'ro' ? 'Despre' : language === 'ru' ? 'О нас' : 'About';
    }
    if (pathname.startsWith('/reels')) return 'Reels';
    if (pathname.startsWith('/contact')) {
      return language === 'ro' ? 'Contact'
        : language === 'en' ? 'Contact'
        : language === 'ru' ? 'Контакт'
        : 'Kontakt';
    }
    return '';
  })();
  
  // Language dropdown state / Sprach-Dropdown-Status / Stare dropdown limbă
  const [showLanguageDropdown, setShowLanguageDropdown] = useState(false);
  const [showMobileLanguageDropdown, setShowMobileLanguageDropdown] = useState(false);
  
  // Blogs dropdown state / Blog-Dropdown-Status / Stare dropdown bloguri
  const [showBlogsDropdown, setShowBlogsDropdown] = useState(false);
  const [showMobileBlogsDropdown, setShowMobileBlogsDropdown] = useState(false);
  const [showMobileRechtlichesDropdown, setShowMobileRechtlichesDropdown] = useState(false);
  const [blogMonths, setBlogMonths] = useState<{month: number; year: number; count: number; label: string}[]>([]);
  // Expanded years in blog archive (for year→months grouping)
  const [expandedYears, setExpandedYears] = useState<Set<number>>(new Set());
  const [expandedMobileYears, setExpandedMobileYears] = useState<Set<number>>(new Set());

  // Pasul 2708017 — aceleaşi rafturi, dar pentru mărturii.
  const [showZeugnisseDropdown, setShowZeugnisseDropdown] = useState(false);
  const [showMobileZeugnisseDropdown, setShowMobileZeugnisseDropdown] = useState(false);
  const [testimonyYears, setTestimonyYears] = useState<ArchiveYear[]>([]);
  const [expandedTestimonyYears, setExpandedTestimonyYears] = useState<Set<number>>(new Set());
  const [expandedMobileTestimonyYears, setExpandedMobileTestimonyYears] = useState<Set<number>>(new Set());
  const [enabledPages, setEnabledPages] = useState<Set<string>>(new Set());

  const toggleTestimonyYear = (year: number, mobile: boolean) => {
    const setter = mobile ? setExpandedMobileTestimonyYears : setExpandedTestimonyYears;
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  };

  // Initialize Supabase client / Supabase-Client initialisieren / Inițializează clientul Supabase
  const supabase = createClient();

  // Check user authentication status on component mount / Benutzer-Authentifizierungsstatus beim Laden der Komponente prüfen / Verifică starea autentificării utilizatorului la montarea componentei
  useEffect(() => {
    // Pasul 0809000 — PLASA DE SIGURANȚĂ.
    // Dacă sesiunea salvată în telefon e stricată sau răspunsul nu mai vine,
    // înainte rămâneam pentru totdeauna în „se încarcă”. Acum ne oprim din
    // așteptat după opt secunde și mergem mai departe ca nelogat.
    let settled = false;
    const guard = setTimeout(() => {
      if (settled) return;
      setLoading(false);
    }, 8000);

    // Get initial session / Anfangssession abrufen / Obține sesiunea inițială
    const getInitialSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        // Sesiune stricată (jeton expirat, date corupte): o ștergem local, ca
        // aplicația să își revină singură, fără „șterge datele site-ului”.
        if (error) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        setUser(session?.user ?? null);
        setIsAdmin(isAdminUser(session?.user));
      } catch {
        setUser(null);
        setIsAdmin(false);
      } finally {
        settled = true;
        clearTimeout(guard);
        setLoading(false);
      }
    };

    getInitialSession();

    // Listen for auth state changes / Auf Authentifizierungsstatusänderungen hören / Ascultă schimbările stării de autentificare
    let hadUser = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event: any, session: any) => {
        settled = true;
        clearTimeout(guard);
        if (session?.user) hadUser = true;

        // Sesiunea a disparut (ex. jeton revocat): inapoi la ecranul de intrare,
        // altfel ramane o pagina fara meniu.
        if (event === 'SIGNED_OUT' && hadUser) {
          const p = window.location.pathname;
          const publicPath =
            p === '/' || p.startsWith('/auth/') || p === '/impressum' ||
            p === '/datenschutz' || p === '/datenloeschung' || p === '/offline';
          if (!publicPath && !isGuestMode()) {
            localStorage.removeItem('radikalSelectedLanguage');
            sessionStorage.removeItem('radikalModalSeen');
            window.location.replace('/');
            return;
          }
        }
        setUser(session?.user ?? null);
        
        // Update admin status / Admin-Status aktualisieren / Actualizează starea de admin
        setIsAdmin(isAdminUser(session?.user));
        setLoading(false);
      }
    );

    return () => {
      clearTimeout(guard);
      subscription.unsubscribe();
    };
  }, [supabase.auth]);

  // Fetch blog months for dropdown / Blog-Monate für Dropdown abrufen / Obține lunile cu bloguri pentru dropdown
  const fetchBlogMonths = useCallback(async () => {
    try {
      // Fetch ALL published blog posts with no implicit limit
      const { data: blogs, error } = await supabase
        .from('blog_posts')
        .select('created_at')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .limit(5000);

      if (error || !blogs) return;

      // Group blogs by month and year / Bloguri grupate pe lună și an / Grupează blogurile pe lună și an
      const monthsMap = new Map<string, {month: number; year: number; count: number}>();
      
      blogs.forEach(blog => {
        const date = new Date(blog.created_at);
        const month = date.getMonth();
        const year = date.getFullYear();
        const key = `${year}-${month}`;
        
        if (monthsMap.has(key)) {
          monthsMap.get(key)!.count++;
        } else {
          monthsMap.set(key, { month, year, count: 1 });
        }
      });

      // Convert to array and add labels / Convertește în array și adaugă etichete
      const monthNames = {
        de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
        en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
        ro: ['Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie', 'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie'],
        ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
      };

      const monthsArray = Array.from(monthsMap.values()).map(item => ({
        ...item,
        label: `${monthNames[language as keyof typeof monthNames]?.[item.month] || monthNames.en[item.month]} ${item.year}`
      }));

      // Sort by year and month descending / Sortare după an și lună descrescător
      monthsArray.sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return b.month - a.month;
      });

      setBlogMonths(monthsArray);
    } catch (error) {
      console.error('Error fetching blog months:', error);
    }
  }, [supabase, language]);

  // Initial fetch + refetch on language change
  useEffect(() => {
    fetchBlogMonths();
  }, [fetchBlogMonths]);

  // Refetch blog months when mobile menu is opened (to catch newly added blogs)
  useEffect(() => {
    if (isMobileMenuOpen) {
      fetchBlogMonths();
    }
  }, [isMobileMenuOpen, fetchBlogMonths]);

  // Anii şi lunile cu mărturii — pasul 2708017
  useEffect(() => {
    let alive = true;
    fetchArchiveYears('testimonies', language).then((y) => {
      if (alive) setTestimonyYears(y);
    });
    return () => {
      alive = false;
    };
  }, [language, isMobileMenuOpen]);

  // Ce pagini sunt pornite — pasul 2708018
  useEffect(() => {
    let alive = true;
    fetchEnabledPages().then((s) => {
      if (alive) setEnabledPages(s);
    });
    return () => {
      alive = false;
    };
  }, [isMobileMenuOpen]);

  // Group blog months by year for hierarchical display / Blog-Monate nach Jahr gruppieren / Grupează lunile cu bloguri pe ani
  const blogYears = React.useMemo(() => {
    const yearsMap = new Map<number, { year: number; months: typeof blogMonths; totalCount: number }>();
    blogMonths.forEach(item => {
      if (!yearsMap.has(item.year)) {
        yearsMap.set(item.year, { year: item.year, months: [], totalCount: 0 });
      }
      const yearGroup = yearsMap.get(item.year)!;
      yearGroup.months.push(item);
      yearGroup.totalCount += item.count;
    });
    // Sort years descending
    return Array.from(yearsMap.values()).sort((a, b) => b.year - a.year);
  }, [blogMonths]);

  const toggleDesktopYear = (year: number) => {
    setExpandedYears(prev => {
      const next = new Set(prev);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  };

  const toggleMobileYear = (year: number) => {
    setExpandedMobileYears(prev => {
      const next = new Set(prev);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  };

  // Close language dropdowns and mobile menu when clicking outside / Sprach-Dropdowns und mobiles Menü schließen beim Klicken außerhalb / Închide dropdown-urile de limbă și meniul mobil când se dă clic în afara lor
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      
      // Close language dropdowns if clicking outside of them / Sprach-Dropdowns schließen, wenn außerhalb geklickt wird / Închide dropdown-urile de limbă dacă se dă clic în afara lor
      if (!target.closest('.language-dropdown')) {
        setShowLanguageDropdown(false);
        setShowMobileLanguageDropdown(false);
      }
      
      // Close blogs dropdown if clicking outside / Închide dropdown-ul bloguri dacă se dă clic în afara lui
      if (!target.closest('.blogs-dropdown')) {
        setShowBlogsDropdown(false);
      }
      
      // Close mobile menu if clicking outside of mobile menu area and hamburger button / Mobiles Menü schließen, wenn außerhalb des mobilen Menübereichs und Hamburger-Buttons geklickt wird / Închide meniul mobil dacă se dă clic în afara zonei de meniu mobil și a butonului hamburger
      if (!target.closest('.mobile-menu-container') && !target.closest('.mobile-menu-button')) {
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Ctrl+K keyboard shortcut for search / Ctrl+K Tastaturkürzel für Suche / Shortcut Ctrl+K pentru căutare
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Ctrl+K or Cmd+K (Mac)
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // STEP 700 / actualizat: blocam scroll-ul paginii cand meniul mobil e deschis.
  // `overflow: hidden` singur NU functioneaza pe iOS Safari — de aceea folosim
  // hook-ul central care pune body pe `position: fixed` si restaureaza pozitia.
  useBodyScrollLock(isMobileMenuOpen);

  // Pasul 2202000: Track reading progress on blog detail pages for header pill
  useEffect(() => {
    if (!isBlogDetailPage) { setBlogReadProgress(0); setRemainingMin(0); return; }
    let words = 0;
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight > 0) {
        const ratio = Math.min(scrollTop / docHeight, 1);
        setBlogReadProgress(Math.min(Math.round(ratio * 100), 100));
        // Timp ramas: cuvintele din text (~200 pe minut) inmultite cu ce a ramas de citit.
        if (!words) {
          const body = document.querySelector('.blog-body-text') as HTMLElement | null;
          words = body ? body.innerText.split(/\s+/).filter(Boolean).length : 0;
        }
        setRemainingMin(words > 0 ? Math.ceil((words * (1 - ratio)) / 200) : 0);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // initial
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isBlogDetailPage]);

  // Pasul 231026a: in articole bara de sus se ascunde la derulare in jos si revine la derulare in sus.
  const isArticlePage =
    /^\/(blogs\/[^/]+|marturii\/m\/[^/]+|andacht\/a\/[^/]+|copii\/a\/[^/]+)$/.test(pathname) &&
    pathname !== '/blogs/arhiva' &&
    pathname !== '/marturii/toate';
  const [navHidden, setNavHidden] = useState(false);
  useEffect(() => {
    if (!isArticlePage || isMobileMenuOpen) {
      setNavHidden(false);
      return;
    }
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - last;
      if (Math.abs(delta) < 10) return;
      setNavHidden(delta > 0 && y > 140);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      setNavHidden(false);
    };
  }, [isArticlePage, isMobileMenuOpen]);

  // Bara de jos: comportamentul ales in admin.
  useEffect(() => {
    const mode = uiSettings.barBehavior;
    const active = mode === 'articles' ? isArticlePage : mode !== 'always';
    if (!active) {
      setBarState('shown');
      return;
    }
    const kind = mode === 'shrink' ? 'shrunk' : mode === 'fade' ? 'faded' : 'hidden';
    const transient = mode === 'idle' || mode === 'fade';
    let last = window.scrollY;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - last;
      if (transient) {
        if (y < 80) {
          setBarState('shown');
        } else if (Math.abs(d) > 4) {
          setBarState(kind);
        }
        last = y;
        clearTimeout(timer);
        timer = setTimeout(() => setBarState('shown'), 280);
        return;
      }
      if (y < 80) setBarState('shown');
      else if (d > 10) setBarState(kind);
      else if (d < -10) setBarState('shown');
      if (Math.abs(d) > 10) last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      setBarState('shown');
    };
  }, [uiSettings.barBehavior, isArticlePage]);

  // Playerul mic se aseaza deasupra barii si se ascunde odata cu ea.
  useEffect(() => {
    document.documentElement.dataset.barState = barState;
  }, [barState]);
  useEffect(() => {
    const root = document.documentElement;
    const el = document.querySelector<HTMLElement>('[data-mobile-nav="bottom"] .bar-inner');
    const measure = () => {
      // `offsetHeight` nu tine cont de transform: masuram corect si cand bara e ascunsa sau in miscare.
      const outer = el?.closest<HTMLElement>('[data-mobile-nav="bottom"]');
      if (!el || !outer || outer.offsetWidth === 0) root.style.removeProperty('--bar-space');
      else root.style.setProperty('--bar-space', `${outer.offsetHeight + 8}px`);
    };
    measure();
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el && ro) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [uiSettings.barStyle, canSeeNav, isMobileMenuOpen, pathname]);

  // Handle language change with persistence
  const handleLanguageChange = async (newLang: 'de' | 'en' | 'ro' | 'ru') => {
    // Limba se schimba pe loc; textele tremura scurt, ca la tema.
    setLanguage(newLang);
    setShowLanguageDropdown(false);
    setShowMobileLanguageDropdown(false);
    if (newLang !== language) runLangFx(uiSettings.calmEffects && uiSettings.langFx === 'shake' ? 'fade' : uiSettings.langFx);
    
    // Save language based on authentication status
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // Authenticated user - save in localStorage
        localStorage.setItem('radikalSelectedLanguage', newLang);
      } else {
        // Guest - save in sessionStorage
        sessionStorage.setItem('radikalGuestLanguage', newLang);
      }
    } catch (error) {
      console.error('Error saving language:', error);
      // Save in sessionStorage as fallback
      sessionStorage.setItem('radikalGuestLanguage', newLang);
    }
  };

  // Handle user logout / Benutzer-Abmeldung verarbeiten / Gestionează deconectarea utilizatorului
  const handleLogout = async () => {
    try {
      setLoading(true);
      
      // Clear any cached auth data first
      // Doar acest dispozitiv: celelalte (telefonul) raman autentificate.
      await supabase.auth.signOut({ scope: 'local' });
      
      // Clear local state immediately
      setUser(null);
      setIsAdmin(false);
      
      // Clear all radikal-related storage so WelcomeModal shows again
      // Alle radikal-bezogenen Speicher löschen damit WelcomeModal wieder erscheint
      // Șterge toate datele radikal din stocare pentru ca WelcomeModal să apară din nou
      localStorage.removeItem('supabase.auth.token');
      localStorage.removeItem('radikalSelectedLanguage');
      sessionStorage.removeItem('radikalModalSeen');
      sessionStorage.removeItem('radikalGuestLanguage');
      sessionStorage.removeItem('radikalSplashShown');
      sessionStorage.removeItem('radikalPendingLanguage');
      
      // Redirect to homepage — WelcomeModal will show with logo + verse
      window.location.href = '/';
    } catch (error) {
      console.error('Logout error:', error);
      // Force logout even if there's an error
      setUser(null);
      setIsAdmin(false);
      localStorage.removeItem('radikalSelectedLanguage');
      sessionStorage.removeItem('radikalModalSeen');
      sessionStorage.removeItem('radikalGuestLanguage');
      sessionStorage.removeItem('radikalSplashShown');
      sessionStorage.removeItem('radikalPendingLanguage');
      window.location.href = '/';
    } finally {
      setLoading(false);
    }
  };

  // Navigation menu items / Navigationsmenü-Elemente / Elemente meniu navigare
  //
  // Pasul 2308006-F — rubrica NEWS.
  // Apare DOAR daca ai pornit-o din admin ȘI exista macar o știre publicată.
  // Dacă toate știrile sunt ciorne, rubrica nu se vede deloc — nici în meniul
  // de sus, nici în hamburger. Semnul roșu (!) arată că e ceva important.
  const navigationItems = [
    { href: '/blogs', label: language === 'de' ? 'Blogs' : language === 'en' ? 'Blogs' : language === 'ro' ? 'Bloguri' : 'Блоги' },
    // Pasul 2608003 — Mărturii
    { href: '/marturii', label: language === 'de' ? 'Zeugnisse' : language === 'en' ? 'Testimonies' : language === 'ro' ? 'Mărturii' : 'Свидетельства' },
    // Pasul 2708018 — apar doar dacă le-ai pornit din Setări → Pagini.
    ...(enabledPages.has('andacht')
      ? [{ href: '/andacht', label: CONTENT_KINDS.andacht.title[language] || CONTENT_KINDS.andacht.title.de }]
      : []),
    ...(enabledPages.has('copii')
      ? [{ href: '/copii', label: CONTENT_KINDS.copii.title[language] || CONTENT_KINDS.copii.title.de }]
      : []),
    ...(enabledPages.has('verset')
      ? [{
          href: '/verset',
          label:
            language === 'de' ? 'Vers des Tages' :
            language === 'en' ? 'Verse of the Day' :
            language === 'ro' ? 'Versetul zilei' : 'Стих дня',
        }]
      : []),
    ...(enabledPages.has('reels') ? [{ href: '/reels', label: 'Reels' }] : []),
    { href: '/about', label: language === 'de' ? 'Über' : language === 'en' ? 'About' : language === 'ro' ? 'Despre' : 'О нас' },
    { href: '/contact', label: language === 'de' ? 'Kontakt' : language === 'en' ? 'Contact' : language === 'ro' ? 'Contact' : 'Контакт' },
    ...(newsMenu.visible
      ? [{ href: '/news', label: newsMenuLabel(language), important: true }]
      : []),
  ];

  return (
    <>
    {/* Pasul 1123: Mobile — Logo top-left, Hamburger top-right (floating), bottom rounded bar with Language/Search/Theme */}
    {/* Desktop — unchanged top nav bar */}
    
    {/* ═══ MOBILE TOP: Logo (left) + Hamburger/X (right) — with blurred dark bar behind ═══ */}
    {/* Visible for logged-in users AND for guests / Sichtbar für eingeloggte Benutzer UND Gäste */}
    {/* Vizibil pentru utilizatorii logați ȘI pentru vizitatori */}
    {canSeeNav && (
    <div className={`fixed top-0 left-0 right-0 z-[210] lg:hidden transition-[transform,opacity] duration-300 ease-out ${navHidden || (barState === 'hidden' && !isMobileMenuOpen) ? '-translate-y-full' : ''}`} style={{ opacity: barState === 'faded' && !isMobileMenuOpen ? 0.22 : undefined }} data-mobile-nav="top">
      {/* Pasul 2102001: Blurred dark background bar — extends edge-to-edge, thin compact bar */}
      <div className="absolute inset-0 bg-white/70 dark:bg-black/70 backdrop-blur-md border-b border-black/10 dark:border-white/10" />
      {/* Pasul 2202000: zero vertical padding — header height comes only from logo+hamburger intrinsic size */}
      <div className="relative flex items-center justify-between px-3 py-0">
      {/* Logo — top left */}
      <UpLink href="/" className="pointer-events-auto flex items-center">
        <Image
          src={theme === 'dark' ? '/radikal.logo.weiß.hintergrund.png' : '/radikal.logo.schwarz.hintergrund.png'}
          alt="Radikal Logo"
          width={120}
          height={120}
          className="rounded-sm h-auto drop-shadow-lg"
          /* Pasul 2308007 — dam si inaltimea, altfel browserul nu stie cat loc sa lase
             si pagina „sare" cand se incarca logo-ul */
          style={{ width: 'clamp(65px, 22vw, 95px)', height: 'auto' }}
        />
      </UpLink>

      {/* Pasul 1202025: Section progress pill — between logo and hamburger (homepage only) */}
      {/* Pasul 2708028 — un singur loc pentru mijlocul barei. „Der Weg" și pilula
          stau suprapuse aici, nu una lângă alta, ca logo-ul să nu mai fie împins. */}
      {isHomePage && !isMobileMenuOpen && (
        <div className="relative flex-1 h-7 mx-2">
          <div className="absolute inset-0 flex items-center justify-center">
            <WayTitle visible={!isSectionScrolled} />
          </div>

          {/* Abschnitts-Fortschritts-Pill / Pilulă progres secțiune */}
          {isSectionScrolled && currentTitle && (
            <div className="absolute inset-0 flex items-center justify-center animate-fadeIn">
              <div className="flex items-center gap-1.5 bg-black/10 dark:bg-white/10 backdrop-blur-sm rounded-full border border-black/10 dark:border-white/10 px-3 py-0.5 max-w-[140px]">
                {/* Tiny progress dot / Kleiner Fortschrittspunkt / Punct mic de progres */}
                <div className="relative w-1.5 h-1.5 flex-shrink-0">
                  <div className="absolute inset-0 rounded-full bg-black/15 dark:bg-white/15" />
                  <div
                    className="absolute inset-0 rounded-full bg-black/70 dark:bg-white/70 transition-transform duration-300 origin-center"
                    style={{ transform: `scale(${0.3 + sectionProgress * 0.7})` }}
                  />
                </div>
                {/* Section title / Abschnittstitel / Titlul secțiunii */}
                <span className="font-cinzel text-[10px] font-semibold text-black/60 dark:text-white/60 truncate uppercase tracking-wider">
                  {currentTitle}
                </span>
                {/* Mini progress bar / Mini-Fortschrittsleiste / Bară de progres mini */}
                <div className="w-5 h-[2px] bg-black/10 dark:bg-white/10 rounded-full overflow-hidden flex-shrink-0">
                  <div
                    className="h-full bg-black/40 dark:bg-white/40 rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${sectionProgress * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pasul 0809001 — titlul paginii, cât timp nu ești pe pagina principală
          și nu se citește un articol (acolo locul îl ia pilula de progres). */}
      {!isHomePage && !isMobileMenuOpen && pageTitle && !(isBlogDetailPage && blogReadProgress > 0) && (
        <div className="relative mx-2 h-7 flex-1">
          <div className="absolute inset-0 flex items-center justify-center">
            <WayTitle visible text={pageTitle} />
          </div>
        </div>
      )}

      {/* Pasul 2202000: Blog reading progress pill — between logo and hamburger (blog detail pages only) */}
      {/* Lese-Fortschritts-Pill — zwischen Logo und Hamburger (nur Blog-Detailseiten) */}
      {/* Pilulă progres citire — între logo și hamburger (doar pagini detaliu blog) */}
      {isBlogDetailPage && blogReadProgress > 0 && !isMobileMenuOpen && (
        <div className="flex-1 flex justify-center px-2 animate-fadeIn">
          <div className="flex items-center gap-1.5 bg-black/10 dark:bg-white/10 backdrop-blur-sm rounded-full border border-black/10 dark:border-white/10 px-3 py-0.5">
            {/* Reading progress percentage / Lesefortschritt in Prozent / Procent progres citire */}
            <span className="font-cinzel text-[10px] font-semibold text-black/60 dark:text-white/60 tracking-wider tabular-nums">
              {blogReadProgress}%
            </span>
            {featureFlags.remainingTime && remainingMin > 0 && blogReadProgress < 100 && (
              <span className="font-cinzel text-[10px] font-semibold text-black/50 dark:text-white/50 tracking-wider tabular-nums">
                ~{remainingMin} {language === 'de' ? 'Min.' : language === 'ru' ? 'мин' : 'min'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Hamburger / X — top right */}
      <button
        onClick={() => { tapLight(); setIsMobileMenuOpen(!isMobileMenuOpen); }}
        className="mobile-menu-button pointer-events-auto p-2 text-black dark:text-white hover:text-black/70 dark:hover:text-white/70 transition-all duration-200 drop-shadow-lg"
        aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
      >
        {isMobileMenuOpen ? (
          <svg style={{ width: 'clamp(22px, 7vw, 28px)', height: 'clamp(22px, 7vw, 28px)' }} viewBox="0 0 22 22" fill="none" className="block">
            <line x1="1" y1="1" x2="21" y2="21" stroke="currentColor" strokeWidth="1.5"/>
            <line x1="21" y1="1" x2="1" y2="21" stroke="currentColor" strokeWidth="1.5"/>
          </svg>
        ) : (
          <svg style={{ width: 'clamp(22px, 7vw, 28px)', height: '16' }} viewBox="0 0 28 16" fill="none" className="block">
            <line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="2" />
            <line x1="0" y1="14" x2="28" y2="14" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}
      </button>
      </div>
    </div>
    )}

    {/* ═══ MOBILE BOTTOM BAR: Rounded floating bar with Language / Search / Theme — Telegram-style ═══ */}
    {/* Visible for logged-in users AND guests / Sichtbar für eingeloggte Benutzer UND Gäste */}
    {/* Pasul 21022026: Bottom bar — higher padding so native phone nav buttons (home/back/recent) stay visible */}
    {canSeeNav && !isMobileMenuOpen && (
      <div
        className="fixed bottom-0 left-0 right-0 z-[210] lg:hidden flex justify-center pb-[calc(env(safe-area-inset-bottom,0px)+18px)] px-4 pointer-events-none transition-[transform,opacity] duration-300 ease-out"
        style={{
          transform: barState === 'hidden' && !showMobileLanguageDropdown ? 'translateY(150%)' : undefined,
          opacity: barState === 'faded' && !showMobileLanguageDropdown ? 0.22 : undefined,
        }}
        data-mobile-nav="bottom"
        data-bar-style={uiSettings.barStyle}
        data-bar-state={barState}
      >
        <div className="bar-inner pointer-events-auto flex items-end justify-evenly gap-1 bg-white/80 dark:bg-black/70 backdrop-blur-xl rounded-2xl border border-black/10 dark:border-white/15 shadow-lg px-3 py-0.5" style={{ minWidth: '200px', maxWidth: '260px' }}>
          {/* Language selector */}
          <div className="relative language-dropdown flex flex-col items-center">
            <button
              onClick={() => { tapLight(); setShowMobileLanguageDropdown(!showMobileLanguageDropdown); }}
              className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors duration-200"
              title={language === 'de' ? 'Sprache' : language === 'en' ? 'Language' : language === 'ro' ? 'Limbă' : 'Язык'}
            >
              <span className={uiSettings.barAnimated ? 'animate-flag-wave' : ''} style={{ width: '22px', height: '15px' }}>
                <LanguageFlag lang={language} className="w-full h-full rounded-sm shadow-sm" />
              </span>
              <span className="bar-label text-[10px] font-semibold opacity-70">
                {language === 'de' ? 'Sprache' : language === 'en' ? 'Lang' : language === 'ro' ? 'Limbă' : 'Язык'}
              </span>
            </button>
            {showMobileLanguageDropdown && (
              <div className="animate-dropdown-up absolute bottom-full mb-3 min-w-[148px] overflow-hidden rounded-2xl border border-black/10 bg-white/95 py-1 shadow-2xl backdrop-blur-xl z-[100] dark:border-white/15 dark:bg-black/90">
                <button onClick={() => handleLanguageChange('de')} className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'de' ? 'bg-black/10 dark:bg-white/10' : ''}`}>
                  <FlagDE className="w-5 h-4 rounded-sm flex-shrink-0" /><span>Deutsch</span>{language === 'de' && <span aria-hidden="true" className="ml-auto pl-3 text-xs opacity-60">✓</span>}
                </button>
                <button onClick={() => handleLanguageChange('en')} className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'en' ? 'bg-black/10 dark:bg-white/10' : ''}`}>
                  <FlagGB className="w-5 h-4 rounded-sm flex-shrink-0" /><span>English</span>{language === 'en' && <span aria-hidden="true" className="ml-auto pl-3 text-xs opacity-60">✓</span>}
                </button>
                <button onClick={() => handleLanguageChange('ro')} className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'ro' ? 'bg-black/10 dark:bg-white/10' : ''}`}>
                  <FlagRO className="w-5 h-4 rounded-sm flex-shrink-0" /><span>Română</span>{language === 'ro' && <span aria-hidden="true" className="ml-auto pl-3 text-xs opacity-60">✓</span>}
                </button>
                <button onClick={() => handleLanguageChange('ru')} className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'ru' ? 'bg-black/10 dark:bg-white/10' : ''}`}>
                  <FlagRU className="w-5 h-4 rounded-sm flex-shrink-0" /><span>Русский</span>{language === 'ru' && <span aria-hidden="true" className="ml-auto pl-3 text-xs opacity-60">✓</span>}
                </button>
              </div>
            )}
          </div>

          {/* Search */}
          <button
            onClick={() => { tapLight(); setIsSearchOpen(true); }}
            className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors duration-200"
            title={language === 'de' ? 'Suchen' : language === 'en' ? 'Search' : language === 'ro' ? 'Căutare' : 'Поиск'}
          >
            <svg className={`w-[22px] h-[22px] ${uiSettings.barAnimated ? 'animate-search-pulse' : ''}`} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M11 6C13.7614 6 16 8.23858 16 11M16.6588 16.6549L21 21M19 11C19 15.4183 15.4183 19 11 19C6.58172 19 3 15.4183 3 11C3 6.58172 6.58172 3 11 3C15.4183 3 19 6.58172 19 11Z" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span className="bar-label text-[10px] font-semibold opacity-70">
              {language === 'de' ? 'Suche' : language === 'en' ? 'Search' : language === 'ro' ? 'Căutare' : 'Поиск'}
            </span>
          </button>

          {/* Theme toggle */}
          <button
            onClick={() => { tapMedium(); toggleTheme(); }}
            className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-all duration-300 group"
            title={theme === 'dark' ? (language === 'de' ? 'Helles Thema' : 'Light Theme') : (language === 'de' ? 'Dunkles Thema' : 'Dark Theme')}
          >
            <span key={theme} className="theme-icon-swap relative block w-[22px] h-[22px]">
              {theme === 'dark' ? (
                <svg className={`w-full h-full ${uiSettings.barAnimated ? 'animate-spin-slow' : ''}`} style={{ animationDuration: '20s' }} viewBox="0 0 64 64" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                  <path fillRule="evenodd" clipRule="evenodd" d="M31.998,14.002c-9.941,0-18,8.059-18,18s8.059,18,18,18 s18-8.059,18-18S41.939,14.002,31.998,14.002z M42.998,33.002c-0.553,0-1-0.447-1-1c0-5.523-4.478-10-10-10c-0.553,0-1-0.447-1-1 s0.447-1,1-1c6.627,0,12,5.373,12,12C43.998,32.555,43.551,33.002,42.998,33.002z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M63,31H53c-0.553,0-1,0.447-1,1s0.447,1,1,1h10 c0.553,0,1-0.447,1-1S63.553,31,63,31z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M11.457,36.47l-3.863,1.035c-0.534,0.144-0.851,0.692-0.707,1.226 c0.143,0.533,0.69,0.85,1.225,0.706l3.863-1.035c0.533-0.143,0.85-0.69,0.707-1.225C12.539,36.644,11.99,36.327,11.457,36.47z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M49.32,22c0.277,0.479,0.888,0.643,1.367,0.366l8.66-5 c0.479-0.276,0.643-0.888,0.365-1.366c-0.275-0.479-0.887-0.642-1.365-0.365l-8.66,5C49.208,20.912,49.045,21.521,49.32,22z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M17.858,46.143c-0.39-0.391-1.023-0.389-1.414,0l-2.828,2.828 c-0.391,0.391-0.39,1.025,0.001,1.415c0.39,0.391,1.022,0.39,1.413-0.001l2.828-2.828C18.249,47.168,18.249,46.534,17.858,46.143z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M42,14.68c0.479,0.276,1.09,0.113,1.367-0.366l5-8.66 C48.644,5.175,48.48,4.563,48,4.287c-0.478-0.276-1.088-0.112-1.365,0.366l-4.999,8.661C41.358,13.793,41.522,14.403,42,14.68z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M26.824,51.318c-0.532-0.143-1.08,0.176-1.225,0.707l-1.035,3.863 c-0.143,0.535,0.176,1.083,0.709,1.226c0.533,0.144,1.08-0.173,1.223-0.708l1.035-3.863C27.676,52.012,27.359,51.463,26.824,51.318z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M32,12c0.554,0,1.001-0.446,1.002-1V1c0-0.553-0.447-1-1.002-1 c-0.551,0-0.998,0.447-0.999,1l0.001,10C31.002,11.553,31.449,12,32,12z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M38.402,52.025c-0.141-0.532-0.689-0.85-1.225-0.707 c-0.533,0.143-0.848,0.692-0.707,1.225l1.035,3.863c0.144,0.535,0.693,0.85,1.227,0.707s0.849-0.689,0.705-1.225L38.402,52.025z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M20.637,14.312c0.275,0.479,0.887,0.643,1.363,0.367 c0.48-0.277,0.645-0.887,0.368-1.367l-5-8.66C17.092,4.174,16.48,4.01,16,4.287c-0.477,0.275-0.641,0.887-0.365,1.365 L20.637,14.312z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M47.558,46.142c-0.388-0.39-1.022-0.39-1.414,0 c-0.391,0.39-0.388,1.024,0,1.414l2.828,2.828c0.392,0.392,1.025,0.389,1.415-0.001c0.391-0.39,0.391-1.021-0.001-1.413 L47.558,46.142z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M4.654,17.365l8.662,4.999c0.477,0.276,1.088,0.113,1.363-0.364 c0.277-0.479,0.115-1.09-0.364-1.367l-8.661-5C5.176,15.356,4.564,15.52,4.287,16C4.013,16.477,4.176,17.089,4.654,17.365z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M52.027,38.4l3.863,1.035c0.535,0.145,1.082-0.176,1.225-0.709 c0.144-0.532-0.172-1.079-0.707-1.223l-3.863-1.035c-0.531-0.145-1.081,0.173-1.225,0.707C51.176,37.709,51.496,38.256,52.027,38.4z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M12,32c0.001-0.554-0.445-1-0.998-1.002L1,31 c-0.552,0-1,0.445-1,1c0.001,0.551,0.448,1,1.001,1l10.001-0.002C11.553,32.998,12.001,32.552,12,32z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M52.545,27.529l3.863-1.035c0.535-0.143,0.85-0.693,0.706-1.227 c-0.142-0.531-0.688-0.848-1.224-0.705l-3.863,1.035c-0.533,0.141-0.85,0.691-0.707,1.225 C51.461,27.356,52.012,27.67,52.545,27.529z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M14.68,42c-0.275-0.48-0.886-0.644-1.365-0.368l-8.661,5.002 C4.176,46.91,4.01,47.52,4.287,48c0.277,0.477,0.889,0.641,1.367,0.365l8.66-5.002C14.791,43.088,14.957,42.479,14.68,42z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M46.144,17.856c0.389,0.392,1.022,0.388,1.414,0l2.828-2.828 c0.392-0.392,0.39-1.024-0.002-1.415c-0.388-0.39-1.021-0.391-1.412,0.001l-2.828,2.828C45.752,16.83,45.754,17.466,46.144,17.856z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M22,49.32c-0.479-0.277-1.088-0.113-1.365,0.364l-5,8.663 c-0.275,0.478-0.115,1.088,0.365,1.365c0.479,0.274,1.09,0.11,1.367-0.367l4.998-8.662C22.641,50.207,22.48,49.597,22,49.32z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M37.178,12.68c0.531,0.145,1.078-0.176,1.225-0.707l1.035-3.863 c0.143-0.535-0.176-1.083-0.709-1.225c-0.531-0.144-1.08,0.172-1.223,0.707l-1.035,3.863C36.324,11.986,36.645,12.536,37.178,12.68z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M32,52c-0.553-0.002-0.998,0.446-1,0.998l0.002,10.004 C31.002,63.552,31.445,64,32,64c0.553,0,1-0.449,1.001-1l-0.003-10.002C32.998,52.447,32.555,52,32,52z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M25.6,11.973c0.139,0.533,0.691,0.85,1.225,0.707 c0.532-0.141,0.846-0.691,0.707-1.225l-1.035-3.863c-0.145-0.535-0.693-0.851-1.227-0.706c-0.531,0.142-0.85,0.688-0.705,1.224 L25.6,11.973z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M43.363,49.687c-0.275-0.478-0.883-0.644-1.363-0.365 c-0.479,0.274-0.641,0.885-0.367,1.364l5.004,8.661c0.275,0.478,0.883,0.644,1.363,0.366c0.479-0.277,0.642-0.889,0.367-1.367 L43.363,49.687z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M16.443,17.856c0.387,0.394,1.023,0.39,1.414,0 c0.391-0.388,0.387-1.021,0-1.414l-2.828-2.828c-0.393-0.392-1.025-0.39-1.415,0.002c-0.39,0.388-0.392,1.021,0.001,1.412 L16.443,17.856z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M59.348,46.633l-8.663-4.997 c-0.478-0.276-1.087-0.116-1.363,0.366c-0.278,0.477-0.112,1.086,0.364,1.364l8.664,4.999c0.477,0.275,1.086,0.115,1.363-0.365 C59.988,47.521,59.824,46.91,59.348,46.633z"/>
                  <path fillRule="evenodd" clipRule="evenodd" d="M11.974,25.599L8.11,24.563c-0.536-0.144-1.083,0.175-1.225,0.708 c-0.144,0.531,0.171,1.08,0.707,1.225l3.863,1.034c0.531,0.146,1.081-0.175,1.225-0.707C12.825,26.293,12.505,25.746,11.974,25.599z"/>
                </svg>
              ) : (
                <svg className={`w-full h-full ${uiSettings.barAnimated ? 'animate-moon-rock' : ''}`} style={uiSettings.barAnimated ? undefined : { color: '#94a3b8' }} viewBox="0 0 384 512" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                  <path d="M223.5 32C100 32 0 132.3 0 256S100 480 223.5 480c60.6 0 115.5-24.2 155.8-63.4c5-4.9 6.3-12.5 3.1-18.7s-10.1-9.7-17-8.5c-9.8 1.7-19.8 2.6-30.1 2.6c-96.9 0-175.5-78.8-175.5-176c0-65.8 36-123.1 89.3-153.3c6.1-3.5 9.2-10.5 7.7-17.3s-7.3-11.9-14.3-12.5c-6.3-.5-12.6-.8-19-.8z"/>
                </svg>
              )}
            </span>
            <span className="bar-label text-[10px] font-semibold opacity-70">
              {language === 'de' ? 'Thema' : language === 'en' ? 'Theme' : language === 'ro' ? 'Temă' : 'Тема'}
            </span>
          </button>

          {/* Reels — la DREAPTA butonului de tema */}
          {/* Culoarea vine din `text-black/70 dark:text-white/70` -> iconul urmeaza tema automat */}
          <button
            onClick={() => { tapLight(); setIsReelsOpen(true); }}
            className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors duration-200 group"
            title="Reels"
          >
            <ReelsIcon className={`w-[22px] h-[22px] ${uiSettings.barAnimated ? 'animate-heartbeat' : ''} transition-transform duration-300 group-hover:scale-110`} />
            <span className="bar-label text-[10px] font-semibold opacity-70">Reels</span>
          </button>
        </div>
      </div>
    )}

    {/* ═══ DESKTOP NAV BAR — unchanged, only visible on lg+ ═══ */}
    {/* Pasul 0809005 — bara de pe Desktop nu verifica deloc daca esti inauntru:
        se vedea intreaga si pe pagina de intrare, pentru oricine. Acum tine
        de aceeasi regula ca bara de pe telefon. */}
    {canSeeNav && (
    <nav className="hidden lg:block fixed top-0 left-0 right-0 z-50 bg-white/20 dark:bg-black/20 backdrop-blur-md border-b border-black/10 dark:border-white/10 [&_a]:whitespace-nowrap [&_button]:whitespace-nowrap [&_span]:whitespace-nowrap">
      <div className="mx-auto w-full max-w-[110rem]" style={{ padding: '0 clamp(8px, 2vw, 24px)' }}>
        <div className="flex h-16 min-w-0 items-center justify-between" style={{ gap: 'clamp(4px, 1vw, 16px)' }}>
          {/* Logo section / Logo-Bereich / Secțiune logo */}
          <div className="flex items-center flex-shrink-0">
            <UpLink href="/" className="flex items-center space-x-3">
              <Image
                src={theme === 'dark' ? '/radikal.logo.weiß.hintergrund.png' : '/radikal.logo.schwarz.hintergrund.png'}
                alt="Radikal Logo"
                width={120}
                height={120}
                className="rounded-sm h-auto"
                /* Pasul 2308007 — vezi comentariul de la logo-ul mobil */
                style={{ width: 'clamp(80px, 28vw, 120px)', height: 'auto' }}
              />
              <span className="font-cinzel text-2xl font-bold text-black dark:text-white tracking-wider">
                
              </span>
            </UpLink>
          </div>

          {/* Pasul 0809001 — titlul paginii, lângă logo, ca să știi mereu unde ești. */}
          {(pageTitle || isHomePage) && (
            <div className="hidden flex-shrink-0 items-center 2xl:flex">
              <WayTitle visible text={pageTitle || undefined} />
            </div>
          )}

          {/* Desktop navigation menu / Desktop-Navigationsmenü / Meniu navigare desktop */}
          {/* Pasul 0809003 — cand pornesti pagini noi (Andacht, Copii, News),
              linkurile se string singure in loc sa se calce unele pe altele. */}
          <div className="flex min-w-0 flex-1 items-center justify-center gap-x-0.5 [&_a]:px-2 [&_a]:text-[13px] xl:[&_a]:px-3 xl:[&_a]:text-sm">
            {/* Blogs dropdown with months submenu / Blog-Dropdown mit Monats-Untermenü / Dropdown bloguri cu submeniu luni */}
            <div 
              className="relative blogs-dropdown"
              onMouseEnter={() => setShowBlogsDropdown(true)}
              onMouseLeave={() => setShowBlogsDropdown(false)}
            >
              <Link
                href="/blogs"
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center space-x-1 ${
                  pathname === '/blogs' || pathname.startsWith('/blogs/')
                    ? 'text-black dark:text-white bg-black/20 dark:bg-white/20'
                    : 'text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10'
                }`}
              >
                <span>{language === 'de' ? 'Blogs' : language === 'en' ? 'Blogs' : language === 'ro' ? 'Bloguri' : 'Блоги'}</span>
                {blogYears.length > 0 && (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                )}
              </Link>
              
              {/* Blogs months dropdown - grouped by year / Blog-Monate-Dropdown nach Jahr gruppiert / Dropdown luni bloguri grupate pe ani */}
              {showBlogsDropdown && blogYears.length > 0 && (
                <div className="absolute top-full left-0 mt-1 w-56 bg-white dark:bg-black rounded-lg shadow-xl py-2 z-50 border border-black/20 dark:border-white/20 max-h-80 overflow-y-auto">
                  {/* All blogs link / Alle Blogs Link / Link toate blogurile */}
                  <Link
                    href="/blogs"
                    className="block px-4 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 font-medium border-b border-black/10 dark:border-white/10"
                    onClick={() => setShowBlogsDropdown(false)}
                  >
                    {language === 'de' ? '🗁 Alle Blogs' : language === 'en' ? '🗁 All Blogs' : language === 'ro' ? '🗁 Toate Blogurile' : '🗁 Все блоги'}
                  </Link>
                  
                  {/* Year groups with expandable months */}
                  {blogYears.map((yearGroup) => (
                    <div key={yearGroup.year}>
                      <button
                        onClick={() => toggleDesktopYear(yearGroup.year)}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 font-medium"
                      >
                        <span className="flex items-center gap-2">
                          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M21 13V8.5C21 6.61438 21 5.67157 20.4142 5.08578C19.8284 4.5 18.8856 4.5 17 4.5L6.99999 4.50002C5.11438 4.50002 4.17157 4.50002 3.58579 5.08581C3 5.67159 3 6.6144 3 8.50002V17C3 18.8856 3 19.8285 3.58579 20.4142C4.17157 21 5.11438 21 7 21H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                            <path d="M3 10H21" stroke="currentColor" strokeWidth="1.5"/>
                            <path d="M8.05 14L8 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <path d="M8.05 17L8 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <path d="M12.05 14L12 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                            <path d="M8 3L8 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                            <path d="M16 3L16 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                          </svg>
                          <span>{yearGroup.year}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs bg-black/10 dark:bg-white/10 px-2 py-0.5 rounded-full">{yearGroup.totalCount}</span>
                          <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${expandedYears.has(yearGroup.year) ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </span>
                      </button>
                      {expandedYears.has(yearGroup.year) && (
                        <div className="border-l-2 border-black/10 dark:border-white/10 ml-5 mb-1">
                          {yearGroup.months.map((item) => (
                            <Link
                              key={`${item.year}-${item.month}`}
                              href={`/blogs?year=${item.year}&month=${item.month + 1}`}
                              className="block px-4 py-1.5 text-sm text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors duration-200"
                              onClick={() => setShowBlogsDropdown(false)}
                            >
                              <span className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M21 13V8.5C21 6.61438 21 5.67157 20.4142 5.08578C19.8284 4.5 18.8856 4.5 17 4.5L6.99999 4.50002C5.11438 4.50002 4.17157 4.50002 3.58579 5.08581C3 5.67159 3 6.6144 3 8.50002V17C3 18.8856 3 19.8285 3.58579 20.4142C4.17157 21 5.11438 21 7 21H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                    <path d="M3 10H21" stroke="currentColor" strokeWidth="1.5"/>
                                    <path d="M8.05 14L8 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                    <path d="M8 3L8 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                    <path d="M16 3L16 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                  </svg>
                                  {item.label.replace(` ${item.year}`, '')}
                                </span>
                                <span className="text-xs bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded-full">{item.count}</span>
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Other navigation items / Andere Navigationselemente / Alte elemente navigare
                Pasul 2308006-F: „Noutăți" vine ultima în listă, deci apare
                singură în dreapta lui Kontakt. */}
            {navigationItems.filter(item => item.href !== '/blogs' && item.href !== '/marturii').map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
                  pathname === item.href
                    ? 'text-black dark:text-white bg-black/20 dark:bg-white/20'
                    : 'text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10'
                }`}
              >
                {item.label}
                {'important' in item && item.important && (
                  <span
                    className="ml-1.5 font-semibold text-red-500"
                    aria-label={
                      language === 'de' ? 'Neu' :
                      language === 'en' ? 'New' :
                      language === 'ro' ? 'Nou' : 'Новое'
                    }
                  >
                    (!)
                  </span>
                )}
              </Link>
            ))}

            {/* Zeugnisse cu rafturi — pasul 2708017 */}
            <div
              className="relative"
              onMouseEnter={() => setShowZeugnisseDropdown(true)}
              onMouseLeave={() => setShowZeugnisseDropdown(false)}
            >
              <Link
                href="/marturii"
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 flex items-center gap-1 ${
                  pathname.startsWith('/marturii')
                    ? 'text-black dark:text-white bg-black/20 dark:bg-white/20'
                    : 'text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10'
                }`}
              >
                <span>
                  {language === 'de' ? 'Zeugnisse' : language === 'en' ? 'Testimonies' : language === 'ro' ? 'Mărturii' : 'Свидетельства'}
                </span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </Link>

              {showZeugnisseDropdown && (
                <div className="absolute top-full left-0 mt-1 w-56 bg-white dark:bg-black rounded-lg shadow-xl py-2 z-50 border border-black/20 dark:border-white/20 max-h-80 overflow-y-auto">
                  <Link
                    href="/marturii"
                    className="block px-4 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 font-medium"
                    onClick={() => setShowZeugnisseDropdown(false)}
                  >
                    {language === 'de' ? 'Rubriken' : language === 'en' ? 'Sections' : language === 'ro' ? 'Rubrici' : 'Рубрики'}
                  </Link>
                  <Link
                    href="/marturii/toate"
                    className="block px-4 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 font-medium border-b border-black/10 dark:border-white/10"
                    onClick={() => setShowZeugnisseDropdown(false)}
                  >
                    {language === 'de' ? 'Alle Zeugnisse' : language === 'en' ? 'All Testimonies' : language === 'ro' ? 'Toate Mărturiile' : 'Все свидетельства'}
                  </Link>

                  {testimonyYears.map((yearGroup) => (
                    <div key={yearGroup.year}>
                      <button
                        onClick={() => toggleTestimonyYear(yearGroup.year, false)}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 font-medium"
                      >
                        <span>{yearGroup.year}</span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs bg-black/10 dark:bg-white/10 px-2 py-0.5 rounded-full">{yearGroup.totalCount}</span>
                          <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${expandedTestimonyYears.has(yearGroup.year) ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </span>
                      </button>
                      {expandedTestimonyYears.has(yearGroup.year) && (
                        <div className="border-l-2 border-black/10 dark:border-white/10 ml-5 mb-1">
                          {yearGroup.months.map((m) => (
                            <Link
                              key={`${m.year}-${m.month}`}
                              href={`/marturii/toate?year=${m.year}&month=${m.month + 1}`}
                              className="block px-4 py-1.5 text-sm text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors duration-200"
                              onClick={() => setShowZeugnisseDropdown(false)}
                            >
                              <span className="flex items-center justify-between">
                                <span>{m.label.replace(` ${m.year}`, '')}</span>
                                <span className="text-xs opacity-60">{m.count}</span>
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admin link for authorized users / Admin-Link für autorisierte Benutzer / Link admin pentru utilizatori autorizați */}
            {user && isAdmin && (
              <Link
                href="/admin"
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors duration-200 ${
                  pathname === '/admin'
                    ? 'text-yellow-300 bg-yellow-500/20'
                    : 'text-yellow-300/80 hover:text-yellow-300 hover:bg-yellow-500/10'
                }`}
              >
                {language === 'de' ? 'Admin' : language === 'en' ? 'Admin' : language === 'ro' ? 'Admin' : 'Админ'}
              </Link>
            )}
          </div>

          {/* Right side controls / Rechte Seitensteuerungen / Controale parte dreaptă */}
          <div className="flex flex-shrink-0 items-center gap-x-1 xl:gap-x-2">
            {/* Language switcher with SVG flag icons / Sprachumschalter mit SVG-Flaggen / Comutator limbă cu icoane steaguri SVG */}
            <div className="relative language-dropdown">
              <button
                onClick={() => setShowLanguageDropdown(!showLanguageDropdown)}
                className="px-3 py-1 rounded-md text-sm font-medium text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2"
                title={language === 'de' ? 'Sprache wechseln' : language === 'en' ? 'Switch Language' : language === 'ro' ? 'Schimbă Limba' : 'Переключить язык'}
              >
                {/* Show SVG flag for selected language / Zeige SVG-Flagge für ausgewählte Sprache / Afișează steag SVG pentru limba selectată */}
                <LanguageFlag lang={language} className="w-6 h-4 rounded-sm shadow-sm" />
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {/* Language dropdown menu with SVG flags */}
              {showLanguageDropdown && (
                <div className="animate-dropdown-down absolute top-full right-0 mt-1 w-36 bg-white dark:bg-black rounded-md shadow-lg py-1 z-50 border border-black/20 dark:border-white/20">
                  <button
                    onClick={() => handleLanguageChange('de')}
                    className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'de' ? 'bg-black/10 dark:bg-white/10' : ''}`}
                  >
                    <FlagDE className="w-5 h-3 rounded-sm" />
                    <span>Deutsch</span>
                  </button>
                  <button
                    onClick={() => handleLanguageChange('en')}
                    className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'en' ? 'bg-black/10 dark:bg-white/10' : ''}`}
                  >
                    <FlagGB className="w-5 h-3 rounded-sm" />
                    <span>English</span>
                  </button>
                  <button
                    onClick={() => handleLanguageChange('ro')}
                    className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'ro' ? 'bg-black/10 dark:bg-white/10' : ''}`}
                  >
                    <FlagRO className="w-5 h-3 rounded-sm" />
                    <span>Română</span>
                  </button>
                  <button
                    onClick={() => handleLanguageChange('ru')}
                    className={`w-full text-left px-3 py-2 text-sm text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-2 ${language === 'ru' ? 'bg-black/10 dark:bg-white/10' : ''}`}
                  >
                    <FlagRU className="w-5 h-3 rounded-sm" />
                    <span>Русский</span>
                  </button>
                </div>
              )}
            </div>

            {/* Search button / Such-Button / Buton căutare */}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="px-3 py-2 rounded-md text-sm font-medium text-white/80 dark:text-white/80 hover:text-white dark:hover:text-white hover:bg-white/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-1"
              title={language === 'de' ? 'Suchen' : language === 'en' ? 'Search' : language === 'ro' ? 'Căutare' : 'Поиск'}
            >
              <FaSearch className="w-4 h-4" />
            </button>

            {/* Reels — pasul 2708008: exista doar pe telefon, desi merge la fel
                si pe calculator. Acum e in ambele locuri. */}
            <button
              onClick={() => { tapLight(); setIsReelsOpen(true); }}
              className="px-3 py-2 rounded-md text-sm font-medium text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-1 group"
              title="Reels"
            >
              <ReelsIcon className="w-4 h-4 transition-transform duration-300 group-hover:scale-110" />
            </button>

            {/* Bookmarks link commented out - replaced by Liked Posts / Lesezeichen-Link auskommentiert - ersetzt durch Liked Posts */}
            {/* {user && (
              <Link
                href="/bookmarks"
                className="px-3 py-2 rounded-md text-sm font-medium text-white/80 dark:text-white/80 hover:text-white dark:hover:text-white hover:bg-white/10 dark:hover:bg-white/10 transition-colors duration-200 flex items-center space-x-1"
                title={language === 'de' ? 'Lesezeichen' : language === 'en' ? 'Bookmarks' : language === 'ro' ? 'Bookmark-uri' : 'Закладки'}
              >
                <FaBookmark className="w-4 h-4" />
              </Link>
            )} */}

            {/* Theme toggle button with animation / Themenumschalter mit Animation / Buton comutare temă cu animație */}
            <button
              onClick={toggleTheme}
              className="px-3 py-2 rounded-md text-sm font-medium text-white/80 dark:text-white/80 hover:text-white dark:hover:text-white hover:bg-white/10 dark:hover:bg-white/10 transition-all duration-300 flex items-center space-x-1 group"
              title={theme === 'dark' ? (language === 'de' ? 'Helles Thema' : language === 'en' ? 'Light Theme' : language === 'ro' ? 'Temă Luminoasă' : 'Светлая тема') : (language === 'de' ? 'Dunkles Thema' : language === 'en' ? 'Dark Theme' : language === 'ro' ? 'Temă Întunecată' : 'Темная тема')}
            >
              <span className="relative w-4 h-4 transition-transform duration-500 ease-out group-hover:scale-110">
                {theme === 'dark' ? (
                  <FaSun className="w-4 h-4 animate-spin-slow text-yellow-50 drop-shadow-[0_0_6px_rgba(255,255,230,0.5)]" style={{ animationDuration: '20s' }} />
                ) : (
                  <FaMoon className="w-4 h-4 text-slate-400 drop-shadow-[0_0_6px_rgba(148,163,184,0.4)] transition-transform duration-300 group-hover:rotate-12" />
                )}
              </span>
            </button>

            {/* Authentication controls / Authentifizierungssteuerungen / Controale autentificare */}
            {!loading && (
              <div className="flex items-center space-x-3">
                {user ? (
                  // Logged in user menu / Angemeldetes Benutzermenü / Meniu utilizator autentificat
                  <div className="flex items-center gap-x-2">
                    <span className="hidden max-w-[9rem] truncate text-sm text-black/80 dark:text-white/80 xl:inline">
                      {user.email}
                    </span>
                    <button
                      onClick={handleLogout}
                      disabled={loading}
                      className="px-3 py-1 rounded-md text-sm font-medium text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200 disabled:opacity-50">
                    
                      {loading ? (language === 'de' ? 'Abmelden...' : language === 'en' ? 'Logging out...' : language === 'ro' ? 'Se deconectează...' : 'Выход...') : 
                                 (language === 'de' ? 'Abmelden' : language === 'en' ? 'Logout' : language === 'ro' ? 'Deconectare' : 'Выйти')}
                    </button>
                  </div>
                ) : (
                  // Login link for guests / Anmelde-Link für Gäste / Link conectare pentru vizitatori
                  <Link
                    href="/auth/login"
                    className="px-3 py-1 rounded-md text-sm font-medium text-black/80 dark:text-white/80 hover:text-black dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors duration-200">
                  
                    {language === 'de' ? 'Anmelden' : language === 'en' ? 'Login' : language === 'ro' ? 'Conectare' : 'Войти'}
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
    )}
    
    {/* ═══ MOBILE FULLSCREEN MENU ═══ */}
    {isMobileMenuOpen && (
      <div className="mobile-menu-container fixed inset-0 z-[200] lg:hidden" style={{ animation: 'mobileMenuSlideIn 0.25s ease-out forwards' }}>
        {/* Background - adapts to theme */}
        <div className="absolute inset-0 bg-white dark:bg-black" />
        <div className="scrollbar-hide relative z-10 flex flex-col h-full text-black dark:text-white overflow-y-auto overscroll-contain">

          {/* Pasul 2708022 — lista a crescut, deci meniul se poate derula.
              Înainte era `overflow-hidden` și ultimele rânduri („Abmelden")
              rămâneau sub marginea ecranului, fără nicio cale de a ajunge la ele. */}
          <div className="flex flex-col justify-center" style={{ padding: '64px clamp(28px, 8vw, 56px) 0' }}>
            <div className="flex flex-col space-y-1">
              {navigationItems.map((item) => (
                item.href === '/blogs' ? (
                  <div key={item.href} className="blogs-dropdown">
                    <button
                      onClick={() => setShowMobileBlogsDropdown(!showMobileBlogsDropdown)}
                      className={`w-full text-left text-[28px] sm:text-[34px] font-light py-2 transition-colors duration-200 flex items-center justify-between ${
                        pathname === '/blogs' || pathname.startsWith('/blogs/')
                          ? 'text-black dark:text-white'
                          : 'text-black/90 dark:text-white/90 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      {blogYears.length > 0 && (
                        <svg className={`w-5 h-5 transition-transform duration-300 ${showMobileBlogsDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
                        </svg>
                      )}
                    </button>
                    {showMobileBlogsDropdown && blogYears.length > 0 && (
                      <div className="ml-4 mt-0.5 space-y-0 border-l border-black/15 dark:border-white/15 pl-4 mb-1 max-h-[30vh] overflow-y-auto">
                        {/* All Blogs link */}
                        <Link
                          href="/blogs"
                          onClick={() => { setIsMobileMenuOpen(false); setShowMobileBlogsDropdown(false); }}
                          className="flex items-center gap-2 py-1.5 text-[18px] sm:text-[22px] text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors"
                        >
                          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 17V8.89627C3 6.16864 3 4.80482 3.82186 3.93706C3.85921 3.89763 3.89763 3.85921 3.93706 3.82186C4.80482 3 6.16864 3 8.89627 3H9.19722C9.91179 3 10.2691 3 10.5895 3.112C10.7852 3.18039 10.9691 3.27879 11.1345 3.40367C11.4054 3.60816 11.6036 3.90544 12 4.5C12.3964 5.09456 12.5946 5.39184 12.8655 5.59633C13.0309 5.72121 13.2148 5.81961 13.4105 5.888C13.7309 6 14.0882 6 14.8028 6H17C18.8856 6 19.8284 6 20.4142 6.58579C21 7.17157 21 8.11438 21 10V10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                            <path d="M6.18537 14.9294C6.57684 13.5201 6.77258 12.8155 7.30902 12.4077C7.84546 12 8.57679 12 10.0394 12H15.7582C18.1648 12 19.3681 12 19.9685 12.7866C20.5688 13.5732 20.2514 14.7339 19.6165 17.0553L19.343 18.0553C18.9556 19.4716 18.7619 20.1797 18.2245 20.5899C17.6871 21 16.953 21 15.4847 21H9.76167C7.34616 21 6.1384 21 5.53812 20.2103C4.93785 19.4205 5.2611 18.2568 5.90759 15.9294L6.18537 14.9294Z" stroke="currentColor" strokeWidth="1.5"/>
                          </svg>
                          {language === 'de' ? 'Alle Blogs' : language === 'en' ? 'All Blogs' : language === 'ro' ? 'Toate Blogurile' : 'Все блоги'}
                        </Link>
                        
                        {/* Year groups with expandable months */}
                        {blogYears.map((yearGroup) => (
                          <div key={yearGroup.year}>
                            <button
                              onClick={() => toggleMobileYear(yearGroup.year)}
                              className="w-full flex items-center gap-2 py-1.5 text-[18px] sm:text-[22px] text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors"
                            >
                              <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M21 13V8.5C21 6.61438 21 5.67157 20.4142 5.08578C19.8284 4.5 18.8856 4.5 17 4.5L6.99999 4.50002C5.11438 4.50002 4.17157 4.50002 3.58579 5.08581C3 5.67159 3 6.6144 3 8.50002V17C3 18.8856 3 19.8285 3.58579 20.4142C4.17157 21 5.11438 21 7 21H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                <path d="M3 10H21" stroke="currentColor" strokeWidth="1.5"/>
                                <path d="M8.05 14L8 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                <path d="M8.05 17L8 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                <path d="M12.05 14L12 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                <path d="M8 3L8 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                <path d="M16 3L16 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                              </svg>
                              <span className="flex-1 text-left font-medium">{yearGroup.year}</span>
                              <span className="text-xs text-black/30 dark:text-white/30 mr-1">{yearGroup.totalCount}</span>
                              <svg className={`w-3 h-3 transition-transform duration-200 ${expandedMobileYears.has(yearGroup.year) ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                            {expandedMobileYears.has(yearGroup.year) && (
                              <div className="ml-3 border-l border-black/10 dark:border-white/10 pl-2 mb-1">
                                {yearGroup.months.map((monthItem) => (
                                  <Link
                                    key={`${monthItem.year}-${monthItem.month}`}
                                    href={`/blogs?year=${monthItem.year}&month=${monthItem.month + 1}`}
                                    onClick={() => { setIsMobileMenuOpen(false); setShowMobileBlogsDropdown(false); }}
                                    className="flex items-center gap-2 py-1.5 text-[16px] sm:text-[18px] text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white transition-colors"
                                  >
                                    <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                      <path d="M21 13V8.5C21 6.61438 21 5.67157 20.4142 5.08578C19.8284 4.5 18.8856 4.5 17 4.5L6.99999 4.50002C5.11438 4.50002 4.17157 4.50002 3.58579 5.08581C3 5.67159 3 6.6144 3 8.50002V17C3 18.8856 3 19.8285 3.58579 20.4142C4.17157 21 5.11438 21 7 21H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                      <path d="M3 10H21" stroke="currentColor" strokeWidth="1.5"/>
                                      <path d="M8.05 14L8 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                      <path d="M8.05 17L8 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                      <path d="M12.05 14L12 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                                      <path d="M8 3L8 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                      <path d="M16 3L16 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                    </svg>
                                    <span className="flex-1">{monthItem.label.replace(` ${monthItem.year}`, '')}</span>
                                    <span className="text-xs text-black/30 dark:text-white/30">{monthItem.count}</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : item.href === '/marturii' ? (
                  /* Pasul 2708017 — mărturiile au acum aceleaşi rafturi ca blogurile */
                  <div key={item.href}>
                    <button
                      onClick={() => setShowMobileZeugnisseDropdown(!showMobileZeugnisseDropdown)}
                      className={`w-full text-left text-[28px] sm:text-[34px] font-light py-2 transition-colors duration-200 flex items-center justify-between ${
                        pathname.startsWith('/marturii')
                          ? 'text-black dark:text-white'
                          : 'text-black/90 dark:text-white/90 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      <svg className={`w-5 h-5 transition-transform duration-300 ${showMobileZeugnisseDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {showMobileZeugnisseDropdown && (
                      <div className="ml-4 mt-0.5 space-y-0 border-l border-black/15 dark:border-white/15 pl-4 mb-1 max-h-[30vh] overflow-y-auto">
                        <Link
                          href="/marturii"
                          onClick={() => { setIsMobileMenuOpen(false); setShowMobileZeugnisseDropdown(false); }}
                          className="block py-1.5 text-[18px] sm:text-[22px] text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors"
                        >
                          {language === 'de' ? 'Rubriken' : language === 'en' ? 'Sections' : language === 'ro' ? 'Rubrici' : 'Рубрики'}
                        </Link>
                        <Link
                          href="/marturii/toate"
                          onClick={() => { setIsMobileMenuOpen(false); setShowMobileZeugnisseDropdown(false); }}
                          className="block py-1.5 text-[18px] sm:text-[22px] text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors"
                        >
                          {language === 'de' ? 'Alle Zeugnisse' : language === 'en' ? 'All Testimonies' : language === 'ro' ? 'Toate Mărturiile' : 'Все свидетельства'}
                        </Link>
                        {testimonyYears.map((yearGroup) => (
                          <div key={yearGroup.year}>
                            <button
                              onClick={() => toggleTestimonyYear(yearGroup.year, true)}
                              className="flex w-full items-center gap-2 py-1.5 text-[18px] sm:text-[22px] text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors"
                            >
                              <span className="flex-1 text-left font-medium">{yearGroup.year}</span>
                              <span className="text-xs text-black/30 dark:text-white/30 mr-1">{yearGroup.totalCount}</span>
                              <svg className={`w-3 h-3 transition-transform duration-200 ${expandedMobileTestimonyYears.has(yearGroup.year) ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                            {expandedMobileTestimonyYears.has(yearGroup.year) && (
                              <div className="ml-3 border-l border-black/10 dark:border-white/10 pl-3">
                                {yearGroup.months.map((m) => (
                                  <Link
                                    key={`${m.year}-${m.month}`}
                                    href={`/marturii/toate?year=${m.year}&month=${m.month + 1}`}
                                    onClick={() => { setIsMobileMenuOpen(false); setShowMobileZeugnisseDropdown(false); }}
                                    className="flex items-center gap-2 py-1 text-[16px] sm:text-[19px] text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white transition-colors"
                                  >
                                    <span className="flex-1">{m.label.replace(` ${m.year}`, '')}</span>
                                    <span className="text-xs text-black/30 dark:text-white/30">{m.count}</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`block text-[28px] sm:text-[34px] font-light py-2 transition-colors duration-200 ${
                      pathname === item.href
                        ? 'text-black dark:text-white'
                        : 'text-black/90 dark:text-white/90 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                    {/* Pasul 2308006-F — semnul roșu (!) lângă „Noutăți",
                        ca să se vadă dintr-o privire că e ceva important. */}
                    {'important' in item && item.important && (
                      <span
                        className="ml-2 align-middle text-[22px] sm:text-[26px] font-semibold text-red-500"
                        aria-label={
                          language === 'de' ? 'Neu' :
                          language === 'en' ? 'New' :
                          language === 'ro' ? 'Nou' : 'Новое'
                        }
                      >
                        (!)
                      </span>
                    )}
                  </Link>
                )
              ))}

              {/* Rechtliches (Legal) expandable submenu / Rechtliches aufklappbares Untermenü / Submeniu extensibil Juridic */}
              <div>
                <button
                  onClick={() => setShowMobileRechtlichesDropdown(!showMobileRechtlichesDropdown)}
                  className="flex items-center justify-between w-full text-[28px] sm:text-[34px] font-light text-black/90 dark:text-white/90 hover:text-black dark:hover:text-white py-2 transition-colors duration-200"
                >
                  <span>
                    {language === 'de' ? 'Rechtliches' : 
                     language === 'en' ? 'Legal' : 
                     language === 'ro' ? 'Legal' : 
                     'Правовая информация'}
                  </span>
                  <svg className={`w-5 h-5 transition-transform duration-300 ${showMobileRechtlichesDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {showMobileRechtlichesDropdown && (
                  <div className="pl-4 pb-1 space-y-1">
                    <Link
                      href="/datenschutz"
                      onClick={() => { setIsMobileMenuOpen(false); setShowMobileRechtlichesDropdown(false); }}
                      className={`flex items-center gap-2 text-[20px] sm:text-[24px] font-light py-1.5 transition-colors duration-200 ${
                        pathname === '/datenschutz'
                          ? 'text-black dark:text-white'
                          : 'text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 17H11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M4 12L11 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M4 7L11 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M17 4L17 20M17 4L14 8M17 4L20 8M17 20L20 16M17 20L14 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <span>
                        {language === 'de' ? 'Datenschutz' : 
                         language === 'en' ? 'Privacy Policy' : 
                         language === 'ro' ? 'Politica de Confidențialitate' : 
                         'Политика конфиденциальности'}
                      </span>
                    </Link>
                    <Link
                      href="/impressum"
                      onClick={() => { setIsMobileMenuOpen(false); setShowMobileRechtlichesDropdown(false); }}
                      className={`flex items-center gap-2 text-[20px] sm:text-[24px] font-light py-1.5 transition-colors duration-200 ${
                        pathname === '/impressum'
                          ? 'text-black dark:text-white'
                          : 'text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 17H11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M4 12L11 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M4 7L11 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M17 4L17 20M17 4L14 8M17 4L20 8M17 20L20 16M17 20L14 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <span>
                        {language === 'de' ? 'Impressum' : 
                         language === 'en' ? 'Legal Notice' : 
                         language === 'ro' ? 'Mențiuni Legale' : 
                         'Юридическая информація'}
                      </span>
                    </Link>
                    <Link
                      href="/datenloeschung"
                      onClick={() => { setIsMobileMenuOpen(false); setShowMobileRechtlichesDropdown(false); }}
                      className={`flex items-center gap-2 text-[20px] sm:text-[24px] font-light py-1.5 transition-colors duration-200 ${
                        pathname === '/datenloeschung'
                          ? 'text-black dark:text-white'
                          : 'text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 7H20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M10 11V17M14 11V17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <path d="M6 7L7 20H17L18 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M9 7V4H15V7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <span>
                        {language === 'de' ? 'Daten löschen' : 
                         language === 'en' ? 'Delete data' : 
                         language === 'ro' ? 'Ștergerea datelor' : 
                         'Удаление данных'}
                      </span>
                    </Link>
                  </div>
                )}
              </div>

              {/* Benachrichtigungen: eigener Punkt unter Rechtliches */}
              <button
                type="button"
                onClick={() => { setIsMobileMenuOpen(false); setIsNotificationsOpen(true); }}
                className="block w-full text-left text-[28px] sm:text-[34px] font-light text-black/90 dark:text-white/90 hover:text-black dark:hover:text-white py-2 transition-colors duration-200"
              >
                {language === 'de' ? 'Benachrichtigungen' :
                 language === 'en' ? 'Notifications' :
                 language === 'ro' ? 'Notificări' :
                 'Уведомления'}
              </button>

              {/* Admin link */}
              {user && isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block text-[28px] sm:text-[34px] font-light text-amber-500/80 dark:text-amber-400/80 hover:text-amber-500 dark:hover:text-amber-400 py-2 transition-colors duration-200"
                >
                  Admin
                </Link>
              )}

              {/* Versiunea aplicatiei (doar in meniul telefonului) */}
              <p className="py-2 text-sm font-light tracking-wide text-black/45 dark:text-white/45">
                {versionText}
              </p>
              {/* Pasul 21082026 — Accesibilitate: reducerea animatiilor (optional, implicit "sistem") */}
              <button
                type="button"
                onClick={() => setMotionPref(motionPref === 'reduced' ? 'system' : 'reduced')}
                aria-pressed={motionPref === 'reduced'}
                className="flex items-center gap-3 py-2 text-left text-base font-light text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white transition-colors duration-200"
              >
                <span
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 ${
                    motionPref === 'reduced' ? 'bg-black dark:bg-white' : 'bg-black/20 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-black transition-transform duration-200 ${
                      motionPref === 'reduced' ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
                <span>
                  {language === 'de' ? 'Animationen reduzieren' :
                   language === 'en' ? 'Reduce animations' :
                   language === 'ro' ? 'Reduce animațiile' :
                   'Уменьшить анимацию'}
                </span>
              </button>
            </div>
          </div>

          {/* Pasul 1125: Logout/Login button — pinned at bottom, Pasul 12006: slightly higher */}
          <div className="flex-shrink-0 pb-4" style={{ padding: '0 clamp(28px, 8vw, 56px) clamp(16px, 3.5vh, 28px)' }}>
            {!loading && (
              user ? (
                <button
                  onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-base font-medium hover:bg-black/85 dark:hover:bg-white/90 transition-colors duration-200"
                >
                  {language === 'de' ? 'Abmelden' : language === 'en' ? 'Logout' : language === 'ro' ? 'Deconectare' : 'Выйти'}
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M1 1L11 11M11 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
                </button>
              ) : isGuest ? (
                // VIZITATOR: nu are ce sa deconecteze -> ii oferim „Anmelden"
                // (Pasul 2208001, la fel ca pe desktop) + intoarcerea la start.
                // GUEST: offer Login (same as desktop) plus back-to-start.
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/auth/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-base font-medium hover:bg-black/85 dark:hover:bg-white/90 transition-colors duration-200"
                  >
                    {language === 'de' ? 'Anmelden' : language === 'en' ? 'Login' : language === 'ro' ? 'Conectare' : 'Войти'}
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M1 10L10 1M10 1H3M10 1V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </Link>
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      clearGuestMode();
                      // sessionStorage curat, ca sa reapara alegerea limbii + Anmelden/Registrieren
                      sessionStorage.removeItem('radikalGuestLanguage');
                      sessionStorage.removeItem('radikalSplashShown');
                      window.location.href = '/';
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-black/25 dark:border-white/25 text-black dark:text-white text-base font-medium hover:bg-black/5 dark:hover:bg-white/10 transition-colors duration-200"
                  >
                    {language === 'de' ? 'Zurück zur Startseite' :
                     language === 'en' ? 'Back to Start Page' :
                     language === 'ro' ? 'Înapoi la pagina de start' :
                     'Назад на стартовую страницу'}
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M10 1L1 10M1 10H8M1 10V3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </button>
                </div>
              ) : (
                <Link
                  href="/auth/login"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-base font-medium hover:bg-black/85 dark:hover:bg-white/90 transition-colors duration-200"
                >
                  {language === 'de' ? 'Anmelden' : language === 'en' ? 'Login' : language === 'ro' ? 'Conectare' : 'Войти'}
                  <svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M1 10L10 1M10 1H3M10 1V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </Link>
              )
            )}
          </div>

        </div>
      </div>
    )}

    <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    <ReelsModal isOpen={isReelsOpen} onClose={() => setIsReelsOpen(false)} />
    {isNotificationsOpen && <NotificationsModal onClose={() => setIsNotificationsOpen(false)} />}
    </>
  );
}
