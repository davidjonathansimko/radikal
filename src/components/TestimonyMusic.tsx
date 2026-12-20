'use client';

// Muzica de fundal sub vocea din Zeugnisse (alegi din admin melodia, volumul si unde se aude).
// Porneste si se opreste odata cu vocea, lin; nu are nicio legatura cu sunetul principal al playerului mic.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAudioHub } from '@/lib/audioHub';
import { useUiSettings } from '@/lib/uiSettings';
import { fetchTestimonyMeta, type TestimonyMeta } from '@/lib/testimonyCatalog';

export default function TestimonyMusic() {
  const s = useAudioHub();
  const { testMusic: m } = useUiSettings();
  const [meta, setMeta] = useState<Record<string, TestimonyMeta> | null>(null);
  const el = useRef<HTMLAudioElement | null>(null);
  const fade = useRef(0);
  const stopTimer = useRef(0);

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

  const want = m.enabled && Boolean(m.url) && !s.external && inScope && (s.playing || s.gap);

  const fadeTo = (a: HTMLAudioElement, target: number, seconds: number, done?: () => void) => {
    window.clearInterval(fade.current);
    if (seconds <= 0) {
      a.volume = target;
      done?.();
      return;
    }
    const from = a.volume;
    const steps = Math.max(1, Math.round((seconds * 1000) / 50));
    let i = 0;
    fade.current = window.setInterval(() => {
      i += 1;
      a.volume = Math.min(1, Math.max(0, from + (target - from) * (i / steps)));
      if (i >= steps) {
        window.clearInterval(fade.current);
        done?.();
      }
    }, 50);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.clearTimeout(stopTimer.current);
    if (!m.url) {
      el.current?.pause();
      return;
    }
    let a = el.current;
    if (!a || a.dataset.src !== m.url) {
      a?.pause();
      a = new Audio(m.url);
      a.loop = true;
      a.preload = 'auto';
      a.dataset.src = m.url;
      a.volume = 0;
      el.current = a;
    }
    const target = Math.min(1, Math.max(0, m.volume / 100));
    if (want) {
      if (a.paused) {
        a.volume = m.fade ? 0 : target;
        void a.play().catch(() => {});
      }
      fadeTo(a, target, m.fade ? 1.4 : 0.2);
    } else if (!a.paused) {
      // O mica asteptare: intre doua marturii vocea se opreste o clipa, iar muzica nu trebuie sa tresara.
      const cur = a;
      stopTimer.current = window.setTimeout(() => fadeTo(cur, 0, m.fade ? 1.2 : 0, () => cur.pause()), 1500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, m.url, m.volume, m.fade]);

  // „Reincepe la fiecare marturie": melodia se intoarce la inceput cand incepe o piesa noua.
  useEffect(() => {
    if (m.restart && want && el.current) el.current.currentTime = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.slug, m.restart]);

  useEffect(
    () => () => {
      window.clearInterval(fade.current);
      window.clearTimeout(stopTimer.current);
      el.current?.pause();
      el.current = null;
    },
    [],
  );

  return null;
}
