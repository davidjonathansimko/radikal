'use client';

// Lista rubricilor pentru stilurile Launcher cu imagine (04-06): pictograma subtire + nume, ultimul rand „Mai mult".
// Culoarea o mosteneste de la parinte (alb pe imagine intunecata, negru pe una deschisa).

import React from 'react';
import Link from 'next/link';
import { useLanguage } from '@/hooks/useLanguage';
import { useNewsMenu } from '@/hooks/useNewsMenu';
import { buildMenuItems } from '@/lib/menuItems';
import LauncherIcon from '@/components/launcher/LauncherIcon';
import Reveal from '@/components/launcher/Reveal';

const MORE: Record<string, string> = { de: 'Mehr', en: 'More', ro: 'Mai mult', ru: 'Ещё' };
const NEW_LABEL: Record<string, string> = { de: 'Neu', en: 'New', ro: 'Nou', ru: 'Новое' };

interface Props {
  enabledPages: Set<string>;
  instant: boolean;
  /** `reveal` = fiecare rand apare cand ajunge in ecran; altfel, intrare rapida la deschiderea paginii. */
  mode: 'reveal' | 'intro';
  size?: 'md' | 'sm';
  /** Ce e deasupra e deja pe ecran: intarzierea (s) a primului rand, la `intro`. */
  startDelay?: number;
  /** Scrie pe un rand mic eticheta ultimului rand mai estompat. */
  className?: string;
}

export default function LauncherMenuList({ enabledPages, instant, mode, size = 'md', startDelay = 0.3, className = '' }: Props) {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const news = useNewsMenu();
  const items = buildMenuItems(lang, enabledPages, news.visible);

  const row = size === 'md' ? 'min-h-[52px] gap-5 py-2' : 'min-h-[42px] gap-4 py-1';
  const label = size === 'md' ? 'text-[1.15rem]' : 'text-[1.05rem]';
  const icon = size === 'md' ? 'h-[26px] w-[26px]' : 'h-6 w-6';
  const base = `flex w-full items-center rounded-2xl text-left text-current transition-opacity active:opacity-60 ${row}`;

  const wrap = (i: number, node: React.ReactNode) =>
    mode === 'reveal' ? (
      <Reveal instant={instant} delay={Math.min(i, 3) * 50}>
        {node}
      </Reveal>
    ) : (
      <div className={instant ? '' : 'launcher-rise'} style={instant ? undefined : { animationDelay: `${startDelay + i * 0.05}s` }}>
        {node}
      </div>
    );

  return (
    <ul className={className}>
      {items.map((item, i) => (
        <li key={item.href}>
          {wrap(
            i,
            <Link href={item.href} className={base}>
              <LauncherIcon id={item.href} className={icon} />
              <span className={`${label} font-light tracking-wide`}>{item.label}</span>
              {item.important && (
                <span className="text-base font-semibold text-red-500" aria-label={NEW_LABEL[lang]}>
                  (!)
                </span>
              )}
            </Link>,
          )}
        </li>
      ))}
      <li>
        {wrap(
          items.length,
          <button type="button" onClick={() => window.dispatchEvent(new Event('radikal-open-menu'))} className={`${base} opacity-70`}>
            <LauncherIcon id="more" className={icon} />
            <span className={`${label} font-light tracking-wide`}>{MORE[lang]}</span>
          </button>,
        )}
      </li>
    </ul>
  );
}
