'use client';

// Muzica de fundal sub vocea din Zeugnisse (alegi din admin melodia, volumul si unde se aude).
// Porneste lin (daca e ales) odata cu vocea; la pauza, la ✕ sau la sfarsit se opreste pe loc. Melodia curge fara tresariri (vezi `loopMusic`).

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAudioHub } from '@/lib/audioHub';
import { useUiSettings } from '@/lib/uiSettings';
import { fetchTestimonyMeta, type TestimonyMeta } from '@/lib/testimonyCatalog';
import { LoopMusic } from '@/lib/loopMusic';

export default function TestimonyMusic() {
  const s = useAudioHub();
  const { testMusic: m } = useUiSettings();
  const [meta, setMeta] = useState<Record<string, TestimonyMeta> | null>(null);
  const engine = useRef<LoopMusic | null>(null);

  const track = s.track;
  const isTestimony = Boolean(track && (track.table === 'testimonies' || track.slug.startsWith('m-')));
  const selected = m.enabled && m.scope === 'selected';

  useEffect(() => {
    if (!m.enabled || !selected) return;
    let alive = true;
    void fetchTestimonyMeta().then((v) => alive && setMeta(v));
    return () => {
      alive = false;
    };
  }, [m.enabled, selected]);

  const inScope = useMemo(() => {
    if (!isTestimony || !track) return false;
    if (m.scope === 'all') return true;
    const raw = track.rawSlug ?? track.slug.replace(/^m-/, '');
    if (m.slugs.includes(raw)) return true;
    const chain = meta?.[track.slug]?.chain ?? (track.chapterId ? [track.chapterId] : []);
    return chain.some((id) => m.sectionIds.includes(id));
  }, [isTestimony, track, m.scope, m.slugs, m.sectionIds, meta]);

  const eligible = m.enabled && Boolean(m.url) && !s.external && inScope;
  const want = eligible && (s.playing || s.gap);
  // Intre doua marturii sunetul se incarca o clipa: atunci muzica, daca deja canta, nu se opreste.
  const hold = eligible && s.loading;

  const get = () => {
    if (!engine.current) engine.current = new LoopMusic();
    return engine.current;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!m.url) {
      engine.current?.dispose();
      engine.current = null;
      return;
    }
    const e = get();
    e.setSource(m.url);
    e.setVolume(m.volume / 100);
    if (want) e.start(m.fade ? 1.4 : 0);
    else if (!(hold && e.running)) e.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, hold, m.url, m.volume, m.fade]);

  // „Reincepe la fiecare marturie": melodia se intoarce la inceput cand incepe o piesa noua.
  // Cu ecranul blocat nu cream elemente audio noi (telefonul poate lua focusul audio vocii): melodia curge mai departe.
  useEffect(() => {
    if (!m.restart || !want) return;
    if (document.visibilityState === 'hidden' && engine.current?.running) return;
    engine.current?.dispose();
    engine.current = null;
    const e = get();
    e.setSource(m.url);
    e.setVolume(m.volume / 100);
    e.start(m.fade ? 1.4 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.slug]);

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  return null;
}
