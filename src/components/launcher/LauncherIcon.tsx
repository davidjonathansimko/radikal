// Pictograme cu contur subtire pentru ecranul Launcher (una pentru fiecare rubrica din meniu).

import React from 'react';

const PATHS: Record<string, React.ReactNode> = {
  '/blogs': (
    <>
      <path d="M2.5 5.5C5 4.2 8.5 4.3 12 6.6c3.5-2.3 7-2.4 9.5-1.1v13c-2.5-1.3-6-1.2-9.5 1.1-3.5-2.3-7-2.4-9.5-1.1z" />
      <path d="M12 6.6v13" />
    </>
  ),
  '/marturii': (
    <>
      <path d="M4 5h16v11H9.5L5 20v-4H4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  '/andacht': (
    <>
      <path d="M12 3.5v2.5M5.2 7.2l1.8 1.8M18.8 7.2 17 9" />
      <path d="M7 15a5 5 0 0 1 10 0" />
      <path d="M3 15h18M6 19h12" />
    </>
  ),
  '/copii': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.8 14.2c.8 1.2 1.9 1.8 3.2 1.8s2.4-.6 3.2-1.8" />
      <path d="M9 9.8h.01M15 9.8h.01" strokeWidth="2.2" />
    </>
  ),
  '/verset': (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2.5" />
      <path d="M4 10h16M8.5 3.5v3M15.5 3.5v3" />
      <path d="M12 12.5v5M10 14.5h4" />
    </>
  ),
  '/reels': (
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="4" />
      <path d="M10.2 9v6l4.8-3z" />
    </>
  ),
  '/about': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" strokeWidth="1.8" />
    </>
  ),
  '/contact': (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4 7.5 8 6 8-6" />
    </>
  ),
  '/news': (
    <>
      <path d="M5 4.5h11a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z" />
      <path d="M18 8.5h1.5a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2H18M8.5 8.5h6M8.5 12h6M8.5 15.5h4" />
    </>
  ),
  more: (
    <>
      <circle cx="6" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18" cy="12" r="1.2" />
    </>
  ),
};

export default function LauncherIcon({ id, className = 'h-[26px] w-[26px]' }: { id: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[id] ?? PATHS.more}
    </svg>
  );
}
