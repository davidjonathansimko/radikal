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

/** Bara de progres: in timp ce o tragi (sau o atingi) doar se muta degetul; sunetul sare abia cand ridici degetul, deci o atingere gresita nu strica redarea pe parcurs. */
export function SeekBar({
  position,
  duration,
  disabled,
  onSeek,
  className = '',
  style,
}: {
  position: number;
  duration: number;
  disabled?: boolean;
  onSeek: (seconds: number) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const commit = () => {
    if (drag === null) return;
    onSeek(drag);
    setDrag(null);
  };
  return (
    <input
      type="range"
      min={0}
      max={Math.max(1, Math.floor(duration))}
      value={drag ?? Math.floor(position)}
      onChange={(e) => setDrag(Number(e.target.value))}
      onPointerUp={commit}
      onPointerCancel={() => setDrag(null)}
      onTouchEnd={commit}
      onKeyUp={commit}
      onBlur={commit}
      className={className}
      style={{ touchAction: 'pan-y', ...style }}
      aria-label="Seek"
      disabled={disabled}
    />
  );
}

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
  const numeral = show && big && info?.mode === 'numeral';
  const poster = show && big && info?.mode === 'poster';
  return (
    <span
      className={`relative block shrink-0 overflow-hidden ${round ? 'rounded-full' : radius ? '' : 'rounded-md'}`}
      style={{ width: size, height: size, borderRadius: round ? undefined : radius, background: !src && show ? '#171717' : 'rgba(0,0,0,0.2)' }}
    >
      {src ? <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" /> : !show ? <span className="flex h-full w-full items-center justify-center font-cinzel text-xs font-bold text-white/80">R.</span> : null}
      {poster && info && !src && (
        <span className="force-white-text absolute inset-0 flex items-center justify-center font-cinzel font-light" style={{ fontSize: size * 0.4 }}>
          {info.badge}
        </span>
      )}
      {poster && info && (
        <span className="force-white-text absolute inset-x-0 bottom-0 flex flex-col items-center px-3 pb-3 pt-10 text-center font-cinzel" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0))', textShadow: '0 1px 6px rgba(0,0,0,0.6)' }}>
          <span className="font-bold uppercase leading-tight tracking-[0.16em]" style={{ fontSize: Math.max(11, size * 0.075) }}>
            {info.chapter}
          </span>
          {info.rubric && (
            <span className="mt-0.5 max-w-full truncate font-medium opacity-85" style={{ fontSize: Math.max(9, size * 0.052) }}>
              {info.rubric}
            </span>
          )}
        </span>
      )}
      {show && info && !poster && (
        <span className="force-white-text absolute inset-0 flex flex-col items-center justify-center text-center font-cinzel" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.6)', background: src ? 'rgba(0,0,0,0.38)' : undefined }}>
          {numeral ? (
            <>
              <span className="font-light leading-none" style={{ fontSize: Math.max(24, size * 0.4) }}>
                {info.badge}
              </span>
              <span className="my-2 block h-px bg-current opacity-60" style={{ width: size * 0.22 }} aria-hidden="true" />
              {info.rubric && (
                <span className="max-w-[86%] font-semibold uppercase leading-tight tracking-[0.16em]" style={{ fontSize: Math.max(9, size * 0.05) }}>
                  {info.rubric}
                </span>
              )}
            </>
          ) : lines ? (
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
