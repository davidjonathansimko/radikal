'use client';

// Versetul zilei pentru panoul de pe desktop: cel publicat pentru azi (daca optiunea e pornita), altfel versetul fix din pagina principala.

import { useLanguage } from '@/hooks/useLanguage';
import { useFeatureFlags } from '@/lib/featureFlags';
import { useHeroDailyVerse } from '@/hooks/useHeroDailyVerse';

const FALLBACK: Record<string, { text: string; reference: string }> = {
  de: { text: 'Weil du aber lauwarm bist und weder kalt noch heiß, will ich dich ausspucken aus meinem Mund.', reference: 'Offenbarung 3:16' },
  en: { text: 'So then because thou art lukewarm, and neither cold nor hot, I will spue thee out of my mouth.', reference: 'Revelation 3:16' },
  ro: { text: 'Astfel, pentru că ești căldicel, nici rece, nici fierbinte, am să te vărs din gura Mea.', reference: 'Apocalipsa 3:16' },
  ru: { text: 'Но, как ты тепл, а не горяч и не холоден, то извергну тебя из уст Моих.', reference: 'Откровение 3:16' },
};

export function useHomeVerse(): { text: string; reference: string } {
  const { language } = useLanguage();
  const lang = ['de', 'en', 'ro', 'ru'].includes(language) ? language : 'de';
  const flags = useFeatureFlags();
  const daily = useHeroDailyVerse(flags.heroDailyVerse, language);
  return daily ?? FALLBACK[lang];
}
