import React, { useEffect, useRef, useState } from 'react';
import type { Currency } from '../types';
import { formatMoney } from '../utils/finance';

interface CountUpMoneyProps {
  value: number;
  currency: Currency;
  durationMs?: number;
}

/**
 * Smoothly animates numeric transitions (count-up / odometer feel) for KPI values.
 */
export const CountUpMoney: React.FC<CountUpMoneyProps> = ({
  value,
  currency,
  durationMs = 420,
}) => {
  const [displayVal, setDisplayVal] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (Math.abs(endVal - startVal) < 0.01) {
      setDisplayVal(endVal);
      prevRef.current = endVal;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayVal(startVal + (endVal - startVal) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <>{formatMoney(displayVal, currency)}</>;
};
