import React, { useEffect, useState } from 'react';

interface Ripple {
  id: number;
  x: number;
  y: number;
}

/**
 * Global pond-ripple overlay: spawns concentric lime-green ripples at every click/tap.
 */
export const PondRippleLayer: React.FC = () => {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  useEffect(() => {
    let counter = 0;
    const handlePointerDown = (e: PointerEvent) => {
      const id = ++counter;
      setRipples((prev) => [...prev.slice(-6), { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 750);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      {ripples.map((r) => (
        <React.Fragment key={r.id}>
          <span
            style={{ left: r.x, top: r.y }}
            className="pond-ripple-outer absolute h-14 w-14 rounded-full border border-[#C6F432]/70 bg-[#C6F432]/10"
          />
          <span
            style={{ left: r.x, top: r.y }}
            className="pond-ripple-inner absolute h-10 w-10 rounded-full border border-[#C6F432]/90"
          />
        </React.Fragment>
      ))}
    </div>
  );
};
