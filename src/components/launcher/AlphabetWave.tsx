'use client';

// Alfabetul „val" (ca la Niagara Launcher): o panglica verticala pe marginea din dreapta.
// Cand pui degetul pe ea, literele din jur se mareste si se curbeaza spre stanga, ca un val; sari la litera de sub deget.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { nearestLetter } from '@/lib/alphabet';
import { useHaptic } from '@/hooks/useHaptic';

interface Props {
  letters: string[];
  /** Literele care au cel putin un text. */
  available: Set<string>;
  /** Ultima litera aleasa. */
  active: string | null;
  onSelect: (letter: string) => void;
}

const SPREAD = 2.1; // cate litere „simte" valul de fiecare parte a degetului
const PUSH = 34; // cat se muta spre stanga litera de sub deget, in px

export default function AlphabetWave({ letters, available, active, onSelect }: Props) {
  const { tapSelection } = useHaptic();
  const boxRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<string | null>(null);
  const [y, setY] = useState<number | null>(null);
  const [vh, setVh] = useState(800);

  useEffect(() => {
    const measure = () => setVh(window.innerHeight);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Panglica ramane intre bara de sus si cea de jos, chiar si pe ecrane scurte.
  const step = Math.max(13, Math.min(22, Math.floor((vh - 230) / letters.length)));
  const height = letters.length * step;

  const touch = useCallback(
    (clientY: number) => {
      const rect = boxRef.current?.getBoundingClientRect();
      if (!rect) return;
      const local = Math.min(height, Math.max(0, clientY - rect.top));
      setY(local);
      const index = Math.min(letters.length - 1, Math.floor(local / step));
      const letter = nearestLetter(index, letters, available);
      if (letter && letter !== lastRef.current) {
        lastRef.current = letter;
        tapSelection();
        onSelect(letter);
      }
    },
    [available, height, letters, onSelect, step, tapSelection],
  );

  const release = () => {
    setY(null);
    lastRef.current = null;
  };

  const shown = y === null ? null : nearestLetter(Math.min(letters.length - 1, Math.floor(y / step)), letters, available);

  return (
    <div
      ref={boxRef}
      role="group"
      aria-label="A–Z"
      data-testid="alphabet-wave"
      className="fixed right-0 top-1/2 z-[60] w-14 -translate-y-1/2 select-none"
      style={{ height, touchAction: 'none', WebkitTouchCallout: 'none' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        touch(e.clientY);
      }}
      onPointerMove={(e) => {
        if (y !== null) touch(e.clientY);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {shown && y !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[5.75rem] flex h-14 w-14 items-center justify-center rounded-full bg-black text-2xl font-light text-white shadow-xl dark:bg-white dark:text-black"
          style={{ top: y - 28 }}
        >
          {shown}
        </div>
      )}
      {letters.map((letter, i) => {
        const center = (i + 0.5) * step;
        const reach = y === null ? 0 : Math.exp(-((y - center) ** 2) / (2 * (step * SPREAD) ** 2));
        const has = available.has(letter);
        return (
          <span
            key={letter}
            aria-hidden="true"
            className="pointer-events-none absolute right-3 flex w-6 items-center justify-center text-[13px] font-medium text-black dark:text-white"
            style={{
              top: i * step,
              height: step,
              opacity: has ? (y === null && letter !== active ? 0.62 : 1) : 0.25,
              transform: `translateX(${-reach * PUSH}px) scale(${1 + reach * 0.95})`,
              fontWeight: reach > 0.55 ? 700 : 500,
              transition: y === null ? 'transform 0.22s ease-out, opacity 0.2s' : 'transform 0.06s linear',
            }}
          >
            {letter}
          </span>
        );
      })}
    </div>
  );
}
