"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type ScrollRevealProps = {
  children: ReactNode;
  reducedMotion: boolean;
  delayMs?: number;
  className?: string;
};

/**
 * Bi-directional viewport reveal: animates in from below when scrolling down,
 * exits softly when leaving the viewport, and replays when scrolling back up.
 */
export function ScrollReveal({
  children,
  reducedMotion,
  delayMs = 0,
  className = "",
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"visible" | "below" | "above">(() =>
    reducedMotion ? "visible" : "below",
  );

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") {
      queueMicrotask(() => setState("visible"));
      return;
    }

    const el = ref.current;
    if (!el) return;

    const updateState = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const topEdge = vh * 0.04;
      const bottomEdge = vh * 0.96;
      const next: "visible" | "below" | "above" =
        rect.top < bottomEdge && rect.bottom > topEdge
          ? "visible"
          : rect.bottom <= topEdge
            ? "above"
            : "below";
      setState((prev) => (prev === next ? prev : next));
    };

    queueMicrotask(updateState);

    let rafId = 0;
    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          updateState();
        });
      }
    };

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        () => scheduleUpdate(),
        { rootMargin: "-4% 0px -4% 0px", threshold: [0, 0.04, 0.2] },
      );
      observer.observe(el);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      observer?.disconnect();
    };
  }, [reducedMotion]);

  const isVisible = reducedMotion || state === "visible";
  const hiddenTransform =
    state === "above"
      ? "-translate-y-4 scale-[0.985]"
      : "translate-y-5 scale-[0.985]";

  return (
    <div
      ref={ref}
      data-scroll-reveal={state}
      style={{
        transitionDelay: isVisible && !reducedMotion ? `${delayMs}ms` : "0ms",
      }}
      className={`${
        reducedMotion
          ? ""
          : "transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[opacity,transform]"
      } ${
        isVisible ? "translate-y-0 scale-100 opacity-100" : `${hiddenTransform} opacity-0`
      } ${className}`}
    >
      {children}
    </div>
  );
}
