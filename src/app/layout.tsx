// Root layout component with global styles and providers / Root-Layout-Komponente mit globalen Stilen und Providern / Componentă layout rădăcină cu stiluri globale și provideri
// This wraps the entire application with necessary providers and styling
// Dies umhüllt die gesamte Anwendung mit notwendigen Providern und Styling
// Aceasta învelește întreaga aplicație cu provideri și stilizare necesare

import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import dynamic from 'next/dynamic';
import './globals.css';
import '@/styles/accessibility.css';
import { LanguageProvider } from '@/hooks/useLanguage';
import { ThemeProvider } from '@/hooks/useTheme';
import Navigation from '@/components/Navigation';
import DesktopSplit from '@/components/DesktopSplit';
import NavigationRescue from '@/components/NavigationRescue';
import FooterComponent from '@/components/FooterComponent';
import { ReadingModeProvider, ReadingModeOverlay } from '@/components/ReadingMode';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import MaintenanceGate from '@/components/MaintenanceGate';
// Organization Schema for SEO / Organisations-Schema für SEO / Schema Organizație pentru SEO
import { OrganizationSchema } from '@/components/schema';

// Dynamic imports for components not critical to initial render
const AnalyticsProvider = dynamic(() => import('@/components/AnalyticsProvider'));
const ServiceWorkerRegistration = dynamic(() => import('@/components/ServiceWorkerRegistration'));
const OfflineIndicator = dynamic(() => import('@/components/ServiceWorkerRegistration').then(m => ({ default: m.OfflineIndicator })));
const CookieConsent = dynamic(() => import('@/components/CookieConsent'));
const ToastProvider = dynamic(() => import('@/components/ToastNotifications'));
const InstallAppPrompt = dynamic(() => import('@/components/InstallAppPrompt'));
const StandaloneGuard = dynamic(() => import('@/components/StandaloneGuard'));
const PushSync = dynamic(() => import('@/components/PushSync'));
const MiniPlayer = dynamic(() => import('@/components/MiniPlayer'));
const TestimonyMusic = dynamic(() => import('@/components/TestimonyMusic'));
const BookmarkSelection = dynamic(() => import('@/components/BookmarkSelection'));
const ErrorReporter = dynamic(() => import('@/components/ErrorReporter'));
const AudioHubSync = dynamic(() => import('@/components/AudioHubSync'));
const ScreenGuard = dynamic(() => import('@/components/ScreenGuard'));
const GuestGates = dynamic(() => import('@/components/GuestGates'));

// BackgroundAnimation commented out for restoration later / BackgroundAnimation auskommentiert für spätere Wiederherstellung / BackgroundAnimation comentat pentru restaurare ulterioară
// import BackgroundAnimation from '@/components/BackgroundAnimation';

// Configure Inter font / Inter-Schrift konfigurieren / Configurează fontul Inter
const inter = Inter({ subsets: ['latin'] });

// Viewport configuration (Next.js 15+) / Viewport-Konfiguration (Next.js 15+) / Configurare viewport (Next.js 15+)
// Pasul 1302000: viewport-fit=cover for fullscreen PWA, zoom disabled in PWA mode
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  themeColor: '#000000',
};

// Metadata for SEO and social sharing / Metadaten für SEO und Social Sharing / Metadate pentru SEO și distribuire socială
export const metadata: Metadata = {
  title: 'RADIKAL. - Radikale Bibellehre Blog',
  description: 'Entdecke radikale Bibellehren und tiefgreifende geistliche Einsichten. Authentische biblische Wahrheiten, die dein Leben transformieren können.',
  keywords: ['Bibel', 'Radikale Lehre', 'Spiritualität', 'Glaube', 'Blog', 'Deutsch', 'Bible', 'Radical Teaching'],
  authors: [{ name: 'D.S.' }],
  creator: 'D.S.',
  publisher: 'Radikal.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.radikal.blog'),
  manifest: '/manifest.json',
  alternates: {
    canonical: '/',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  robots: {
    index: true,
    follow: true,
  },
  // Pasul 2708009 — dovada pentru Google Search Console.
  // Codul NU este un secret: Google cere tocmai sa fie vizibil in pagina.
  // De aceea variabila trebuie sa fie de tip „Config" in Vercel, nu „Secret".
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
  },
  openGraph: {
    title: 'RADIKAL. - Radikale Bibellehre Blog',
    description: 'Entdecke radikale Bibellehren und tiefgreifende geistliche Einsichten.',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://www.radikal.blog',
    siteName: 'RADIKAL.',
    locale: 'de_DE',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'RADIKAL Blog',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RADIKAL. - Radikale Bibellehre Blog',
    description: 'Entdecke radikale Bibellehren und tiefgreifende geistliche Einsichten.',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de" translate="no" className="scroll-smooth notranslate" suppressHydrationWarning>
      <head>
        {/* Textele sunt deja in DE/EN/RO/RU (cod sau DeepL): Chrome nu trebuie sa ofere traducere. */}
        <meta name="google" content="notranslate" />
        {/* Pasul 2102005: Initialize theme + language before page loads */}
        {/* Set lang attribute from localStorage for SEO / Setze lang-Attribut aus localStorage für SEO */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                var savedTheme = localStorage.getItem('radikal-theme');
                if (savedTheme === 'light') {
                  document.documentElement.classList.add('light');
                } else {
                  document.documentElement.classList.add('dark');
                }
                var savedLang = localStorage.getItem('radikal-language');
                if (savedLang) {
                  document.documentElement.lang = savedLang;
                }
                // Stilul de culoare (admin) inainte de prima desenare, ca sa nu clipeasca.
                try {
                  var ui = JSON.parse(localStorage.getItem('radikalUiSettings') || '{}');
                  if (ui && typeof ui.themeStyle === 'string') document.documentElement.setAttribute('data-theme-style', ui.themeStyle);
                } catch (e) {}
              })();
            `,
          }}
        />
        {/* Hide nav/footer instantly on homepage via CSS before React loads */}
        {/* This prevents any flash of navigation/footer before WelcomeModal appears */}
        {/* Versteckt nav/footer sofort auf der Homepage via CSS bevor React lädt */}
        {/* Ascunde nav/footer instant pe homepage via CSS înainte ca React să se încarce */}
        <style
          dangerouslySetInnerHTML={{
            __html: `
              body.modal-active nav,
              body.modal-active footer {
                display: none !important;
              }
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // This script runs in <head> - we use documentElement to flag pages that need nav/footer hidden
              // The body script will transfer this to body.modal-active once body exists
              // Dieses Script läuft im <head> - wir markieren Seiten die nav/footer verstecken müssen
              // Acest script rulează în <head> - marcăm paginile care trebuie să ascundă nav/footer
              var p = window.location.pathname;
              if (p === '/' || p.indexOf('/auth/') === 0) {
                document.documentElement.classList.add('radikal-hide-nav');
              }
            `,
          }}
        />
        {/* RADIKAL Typography System - Google Fonts */}
        {/* Cinzel für Titel, EB Garamond für Text, Montserrat für Blog */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Pasul 2102000: Removed preload for Cinzel — it caused "preloaded but not used" console warnings */}
        {/* The stylesheet link below loads Cinzel anyway; preload duplicated the request with mismatched weights */}
        {/* Google Fonts: Cinzel + EB Garamond + Montserrat (with cyrillic) - optimized weights */}
        <link 
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Montserrat:wght@300;400;500;600;700&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500;1,600&family=Caveat:wght@400;500;600&family=Playfair+Display:ital,wght@0,400;1,400;1,500&family=Libre+Baskerville:ital,wght@0,400;1,400&family=Bodoni+Moda:ital,wght@0,400;1,400;1,500&family=Marck+Script&display=swap&subset=cyrillic,latin-ext" 
          rel="stylesheet" 
        />
        {/* Favicon / Favicon / Favicon */}
        {/* Using black background logo for browser tab / Logo mit schwarzem Hintergrund für Browser-Tab / Logo cu fundal negru pentru tab-ul browser-ului */}
        <link rel="icon" href="/radikal.logo.schwarz.hintergrund.png" />
        
        {/* Pasul 1302000: PWA fullscreen — Apple/iOS specific meta tags */}
        {/* iOS: Enable fullscreen PWA mode / iOS: Fullscreen-PWA-Modus aktivieren / iOS: Activează modul PWA fullscreen */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="RADIKAL" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        
        {/* Android: Fullscreen immersive mode hint / Android: Fullscreen-Immersiv-Modus-Hinweis */}
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body suppressHydrationWarning className={`${inter.className} min-h-screen transition-colors duration-300 bg-white dark:bg-black text-black dark:text-white`}>
        {/* Immediately add modal-active to body on homepage to hide nav/footer before React renders */}
        {/* This script runs as the FIRST thing inside <body>, before any components render */}
        {/* Sofort modal-active auf body auf der Homepage hinzufügen um nav/footer auszublenden */}
        {/* Adaugă imediat modal-active pe body pe homepage pentru a ascunde nav/footer */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (document.documentElement.classList.contains('radikal-hide-nav')) {
                document.body.classList.add('modal-active');
              }
              // Pasul 1302000: PWA fullscreen mode detection + disable zoom
              // Detect if running as installed PWA (standalone or fullscreen)
              var isPWA = window.matchMedia('(display-mode: standalone)').matches || 
                          window.matchMedia('(display-mode: fullscreen)').matches || 
                          window.navigator.standalone === true;
              if (isPWA) {
                document.documentElement.classList.add('pwa-mode');
                // Disable pinch-to-zoom in PWA mode (apps don't allow zoom)
                document.addEventListener('touchstart', function(e) {
                  if (e.touches.length > 1) { e.preventDefault(); }
                }, { passive: false });
                // Disable double-tap zoom in PWA mode
                var lastTouchEnd = 0;
                document.addEventListener('touchend', function(e) {
                  var now = Date.now();
                  if (now - lastTouchEnd <= 300) { e.preventDefault(); }
                  lastTouchEnd = now;
                }, { passive: false });
              }
            `,
          }}
        />
        {/* ThemeProvider and LanguageProvider wrap the entire app / ThemeProvider und LanguageProvider umhüllen die gesamte App / ThemeProvider și LanguageProvider învelește întreaga aplicație */}
        {/* Body uses CSS variables and .light class to switch themes / Body verwendet CSS-Variablen und .light-Klasse zum Wechseln von Themes / Body folosește variabile CSS și clasa .light pentru a schimba temele */}
        <ThemeProvider>
          <LanguageProvider>
            {/* Analytics tracking for admin dashboard / Analytics-Tracking für Admin-Dashboard / Tracking analytics pentru dashboard admin */}
            <AnalyticsProvider>
              {/* Toast notifications / Toast-Benachrichtigungen / Notificări toast */}
              <ToastProvider>
                {/* Reading mode for font size adjustments / Lesemodus für Schriftgrößenanpassungen / Mod citire pentru ajustări dimensiune font */}
                <ReadingModeProvider>
                  {/* Pasul 2308004 (A) — poarta „mod în lucru".
                      Cat timp modul e pornit, vizitatorii vad DOAR ecranul cu
                      lucrari: fara navigatie, fara intro, fara login/guest.
                      Adminul trece prin poarta si lucreaza normal. */}
                  <MaintenanceGate>
                  {/* Noise/Grain texture overlay for aesthetic effect / Rausch/Körnung-Textur-Overlay für ästhetischen Effekt / Suprapunere textură zgomot/granulație pentru efect estetic */}
                  <div className="noise-overlay" aria-hidden="true" />
                  
                  {/* Background animation component commented out for restoration later / Hintergrundanimations-Komponente für spätere Wiederherstellung auskommentiert / Componenta animație fundal comentată pentru restaurare ulterioară */}
                  {/* <BackgroundAnimation /> */}
                    
                  {/* Pasul 2308010 — „Sari la conținut": invizibil cu mausul,
                      apare la prima apăsare de Tab. Ajută cititorul de ecran și
                      pe cine navighează doar de la tastatură. */}
                  <a href="#main-content" className="skip-link">
                    Zum Inhalt springen
                  </a>

                  {/* Main navigation / Hauptnavigation / Navigare principală */}
                  <Navigation />
                  <DesktopSplit />

                  {/* Pasul 0809005 — daca navigarea interna se blocheaza, ducem
                      cititorul mai departe pe drumul obisnuit. */}
                  <NavigationRescue />
                  
                  {/* Reading mode overlay for distraction-free reading / Lesemodus-Overlay für ablenkungsfreies Lesen / Suprapunere mod citire pentru lectură fără distrageri */}
                  <ReadingModeOverlay />

                  {/* Pasul 2102003: Mobile — pt-12 for ultra-thin header, pb-24 for bottom bar; Desktop — pt-16 for top nav */}
                  <main id="main-content" tabIndex={-1} className="relative z-10 pt-12 pb-24 lg:pb-0 lg:pt-16">
                    <ErrorBoundary>
                      {children}
                    </ErrorBoundary>
                  </main>
                  
                  {/* Footer with additional information / Fußzeile mit zusätzlichen Informationen / Footer cu informații suplimentare */}
                  <FooterComponent />
                  
                  {/* PWA Service Worker Registration / PWA Service Worker Registrierung / Înregistrare PWA Service Worker */}
                  <ServiceWorkerRegistration />
                  
                  {/* Offline indicator / Offline-Anzeige / Indicator offline */}
                  <OfflineIndicator />
                  
                  {/* GDPR Cookie Consent Banner / DSGVO Cookie-Einwilligungs-Banner / Banner Consimțământ Cookie GDPR */}
                  <CookieConsent />
                  
                  {/* Pasul 2308008: banner „instaleaza aplicatia" (PWA) */}
                  <InstallAppPrompt />
                  <StandaloneGuard />
                  <PushSync />
                  <MiniPlayer />
                  <TestimonyMusic />
                  <BookmarkSelection />
                  <AudioHubSync />
                  <GuestGates />
                  <ErrorReporter />
                  <ScreenGuard />
                  
                  {/* Organization Schema for SEO / Organisations-Schema für SEO / Schema Organizație pentru SEO */}
                  <OrganizationSchema />
                  </MaintenanceGate>
                </ReadingModeProvider>
              </ToastProvider>
            </AnalyticsProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
