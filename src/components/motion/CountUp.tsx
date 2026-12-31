"use client";

import { useEffect, useRef, useState } from "react";

/** True when the OS asks for less motion. Re-evaluates if the user flips it. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * A number that rolls to its new value instead of snapping.
 *
 * Driven by requestAnimationFrame rather than a CSS transition, because the
 * thing being animated is the text content itself — there is no CSS property
 * that interpolates "84.8" into "84.2".
 *
 * Deliberately NOT animated on first paint when the card is already
 * animating in: a count-up racing a fade-in reads as a glitch. It animates
 * when the value *changes*, which is when the movement actually means
 * something ("this went up").
 */
export function CountUp({
  value,
  decimals = 0,
  duration = 700,
  prefix = "",
  suffix = "",
  className = "",
  animateOnMount = false,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  animateOnMount?: boolean;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(animateOnMount ? 0 : value);
  const from = useRef(animateOnMount ? 0 : value);
  const raf = useRef(0);

  useEffect(() => {
    if (reduced || !Number.isFinite(value)) { setShown(value); from.current = value; return; }
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    // easeOutCubic — fast enough to feel responsive, slow enough at the end
    // that the final digits are readable as they settle.
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(a + (b - a) * ease(t));
      if (t < 1) raf.current = requestAnimationFrame(step);
      else from.current = b;
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration, reduced]);

  const text = Number.isFinite(shown)
    ? shown.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : "—";

  return <span className={`tabular-nums ${className}`}>{prefix}{text}{suffix}</span>;
}
