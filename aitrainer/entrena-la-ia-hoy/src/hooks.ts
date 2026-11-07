import { useEffect, useRef, useState } from "react";
import { countEquipo } from "./lib/supabase";

/* Prefiere menos movimiento (accesibilidad) */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return reduced;
}

/* Título que se "decodifica" como señal (scramble → texto real) */
export function useScramble(text: string): string {
  const reduced = usePrefersReducedMotion();
  const [out, setOut] = useState(() => text);
  useEffect(() => {
    if (reduced) {
      setOut(text);
      return;
    }
    const glyphs = "▓▒░<>/#*+×=·01";
    const chars = Array.from(text);
    const total = Math.max(42, chars.length + 16);
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame++;
      const p = frame / total;
      const settled = Math.floor(p * chars.length);
      let s = "";
      for (let i = 0; i < chars.length; i++) {
        if (i < settled || chars[i] === " ") s += chars[i];
        else s += glyphs[(Math.random() * glyphs.length) | 0];
      }
      setOut(frame < total ? s : text);
      if (frame < total) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, reduced]);
  return out;
}

/* Número que sube de 0 → objetivo con easing */
export function useCountUp(target: number | null, duration = 1500): number | null {
  const reduced = usePrefersReducedMotion();
  const [val, setVal] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    if (target == null) return;
    if (reduced) {
      prev.current = target;
      setVal(target);
      return;
    }
    const from = prev.current;
    if (from === target) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(from + (target - from) * e));
      if (p < 1) raf = requestAnimationFrame(tick);
      else prev.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, duration]);
  return target == null ? null : val;
}

/* Revelado al entrar en viewport (una sola vez) */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, inView };
}

/* Timecode que avanza (REC 00:00:00) */
export function useTimecode(): string {
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/* Contador "en vivo" desde equipo_empowerlink (refresca cada 2 min) */
export function useLiveCount(intervalMs = 120000) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const c = await countEquipo();
        if (alive && c != null) {
          setCount(c);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const id = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [intervalMs]);
  return { count, failed };
}
