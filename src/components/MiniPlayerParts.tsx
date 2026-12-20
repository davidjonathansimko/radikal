'use client';

// Piese comune ale playerului mic (bara si ferestrele lui).

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import type { CoverInfo } from '@/hooks/useTestimonyCover';

/** Glisarea in jos din mijlocul de sus al ferestrei o inchide (ca butonul ✕). */
export function useSheetDrag(onClose: () => void) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ y: number; t: number } | null>(null);
  const finish = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s) return;
    const d = Math.max(0, e.clientY - s.y);
    const v = d / Math.max(1, Date.now() - s.t);
    if (d > 110 || (d > 40 && v > 0.6)) {
      setDy(window.innerHeight);
      window.setTimeout(onClose, 180);
    } else setDy(0);
  };
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      start.current = { y: e.clientY, t: Date.now() };
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (start.current) setDy(Math.max(0, e.clientY - start.current.y));
    },
    onPointerUp: finish,
    onPointerCancel: finish,
  };
  return { dy, dragging, handlers };
}

export const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

// Regula globala a temei luminoase coloreaza negru tot ce e in interiorul unui buton; aceste clase (cu „dark:text-") scot iconita din regula.
const KEEP = 'text-inherit dark:text-inherit';

export function PlayIcon({ playing, size = 18 }: { playing: boolean; size?: number }) {
  return playing ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={KEEP}>
      <rect x="6" y="5" width="4" height="14" rx="1" className={KEEP} />
      <rect x="14" y="5" width="4" height="14" rx="1" className={KEEP} />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true" className={KEEP}>
      <path className={KEEP} d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" />
    </svg>
  );
}

export function ReplayIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={KEEP}>
      <path className={KEEP} d="M3.5 12a8.5 8.5 0 1 0 2.9-6.4" />
      <path className={KEEP} d="M3.5 4v4.6h4.6" />
    </svg>
  );
}

/**
 * Coperta. Cu `info` (Zeugnisse) apare peste imagine cifra romana a capitolului; la coperta mare (`big`) si textul ales in admin.
 * Fara imagine, textul sta pe un camp negru.
 */
export function Cover({ src, size, round = false, radius, info, big = false }: { src?: string | null; size: number; round?: boolean; radius?: number; info?: CoverInfo | null; big?: boolean }) {
  const show = Boolean(info && info.mode !== 'none' && info.badge);
  const lines = show && big && info && (info.mode === 'chapter' || info.mode === 'chapterRubric');
  return (
    <span
      className={`relative block shrink-0 overflow-hidden ${!src && show ? 'bg-neutral-900' : 'bg-black/20'} ${round ? 'rounded-full' : radius ? '' : 'rounded-md'}`}
      style={{ width: size, height: size, borderRadius: round ? undefined : radius }}
    >
      {src ? <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" /> : !show ? <span className="flex h-full w-full items-center justify-center font-cinzel text-xs font-bold text-white/80">R.</span> : null}
      {show && info && (
        <span className={`force-white-text absolute inset-0 flex flex-col items-center justify-center text-center font-cinzel ${src ? 'bg-black/40' : ''}`} style={{ textShadow: '0 1px 8px rgba(0,0,0,0.6)' }}>
          {lines ? (
            <>
              {info.mode === 'chapterRubric' && info.rubric && (
                <span className="mb-1 max-w-[88%] font-semibold uppercase leading-tight tracking-[0.14em]" style={{ fontSize: Math.max(9, size * 0.055) }}>
                  {info.rubric}
                </span>
              )}
              <span className="max-w-[90%] font-bold uppercase leading-tight tracking-[0.1em]" style={{ fontSize: Math.max(12, size * 0.12) }}>
                {info.chapter}
              </span>
              <span className="font-light leading-none tabular-nums" style={{ fontSize: Math.max(18, size * 0.24), marginTop: size * 0.03 }}>
                {info.num}
              </span>
            </>
          ) : (
            <span className="font-semibold leading-none" style={{ fontSize: Math.max(11, size * (big ? 0.34 : 0.46)) }}>
              {info.badge}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
