'use client';

// Tine playerul audio la zi cu limba aplicatiei: titlul si categoria in limba curenta (si in notificarea telefonului),
// iar la schimbarea limbii blogul care ruleaza reincepe de la inceput in limba noua. Nu deseneaza nimic.

import { useEffect } from 'react';
import { hub, useAudioHub } from '@/lib/audioHub';
import { useUiSettings } from '@/lib/uiSettings';
import { useLanguage } from '@/hooks/useLanguage';
import { useTrackTitles, useCategories, categoryOf } from '@/hooks/useTrackTitles';
import { touchStreak } from '@/lib/streak';
import { useTestimonyEnrich } from '@/hooks/useTestimonyCover';
import { warmVoiceFx } from '@/lib/voiceFx';

export default function AudioHubSync() {
  const { language } = useLanguage();
  const ui = useUiSettings();
  const s = useAudioHub();
  const cats = useCategories();
  const track = s.track;
  const titleOf = useTrackTitles(track ? [track] : [], language);

  useEffect(() => {
    hub.setLanguage(language);
  }, [language]);

  useEffect(() => {
    if (ui.miniPlayer !== 'off') hub.restoreLast();
  }, [ui.miniPlayer]);

  useEffect(() => {
    if (ui.todayStreak) touchStreak();
  }, [ui.todayStreak]);

  // Filtrul de voce „doar unde aleg eu": seriile si capitolele se incarca din timp.
  useEffect(() => {
    warmVoiceFx();
  }, [ui.voiceFx]);

  const title = track ? titleOf(track) : '';
  const category = track ? categoryOf(cats, track, language) : '';
  // Imaginea rubricii (la Zeugnisse) apare pe ecranul de blocare in locul siglei.
  const enrich = useTestimonyEnrich(language);
  const image = track ? enrich(track).imageUrl ?? null : null;
  useEffect(() => {
    if (!track) {
      if (s.display) hub.setDisplay(null);
      return;
    }
    if (!title) return;
    if (s.display?.title !== title || s.display?.category !== category || (s.display?.image ?? null) !== image) hub.setDisplay({ title, category, image });
  }, [track, title, category, image, s.display]);

  // Cat timp se aude ceva si aplicatia e pe ecran, telefonul nu stinge ecranul (ca la YouTube). Optiune din admin.
  const awake = ui.keepScreenOn && s.playing && !s.external;
  useEffect(() => {
    if (!awake || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    type Lock = { release: () => Promise<void> };
    let lock: Lock | null = null;
    let alive = true;
    const acquire = async () => {
      if (!alive || lock || document.visibilityState !== 'visible') return;
      try {
        lock = await (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<Lock> } }).wakeLock.request('screen');
        if (!alive) void lock.release().catch(() => {});
      } catch {
        lock = null;
      }
    };
    // La ecran blocat telefonul elibereaza singur; la revenire se cere din nou.
    const onVisible = () => {
      lock = null;
      void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [awake]);

  return null;
}
