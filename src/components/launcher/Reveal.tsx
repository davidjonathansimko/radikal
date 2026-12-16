'use client';

import React, { useEffect, useRef, useState } from 'react';

/** Apare lin cand intra in ecran (sau imediat, fara animatie). */
export default function Reveal({ instant, delay = 0, className = '', children }: { instant: boolean; delay?: number; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(instant);
  useEffect(() => {
    if (instant) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [instant]);
  return (
    <div ref={ref} className={`launcher-reveal ${shown ? 'in' : ''} ${className}`} style={{ transitionDelay: shown ? `${delay}ms` : undefined }}>
      {children}
    </div>
  );
}
