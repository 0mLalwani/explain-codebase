"use client";

import { useEffect, useRef } from "react";

type CustomCursorProps = {
  reducedMotion: boolean;
};

export function CustomCursor({ reducedMotion }: CustomCursorProps) {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (typeof window === "undefined" || reducedMotion) {
      document.documentElement.classList.remove("has-custom-cursor");
      return;
    }

    const isFine = window.matchMedia("(pointer: fine) and (hover: hover)").matches;
    if (!isFine) {
      document.documentElement.classList.remove("has-custom-cursor");
      return;
    }

    const dot = dotRef.current;
    const ring = ringRef.current;
    const labelEl = labelRef.current;
    if (!dot || !ring || !labelEl) return;

    let tx = -100;
    let ty = -100;
    let rx = -100;
    let ry = -100;
    let initialized = false;
    let isHovering = false;
    let isPressed = false;
    let currentLabel = "";
    let rafId = 0;

    const applyRingStyle = () => {
      const scale = isPressed ? 0.82 : currentLabel ? 1.55 : isHovering ? 1.38 : 1;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%) scale(${scale})`;
      ring.style.borderColor =
        isHovering || currentLabel
          ? "rgba(56, 189, 248, 0.85)"
          : "rgba(148, 163, 184, 0.45)";
      ring.style.backgroundColor =
        currentLabel
          ? "rgba(10, 15, 24, 0.85)"
          : isHovering
            ? "rgba(56, 189, 248, 0.08)"
            : "transparent";
    };

    const tick = () => {
      rafId = 0;
      rx += (tx - rx) * 0.15;
      ry += (ty - ry) * 0.15;
      applyRingStyle();

      if (Math.abs(tx - rx) > 0.35 || Math.abs(ty - ry) > 0.35) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const updateTargetState = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      const interactive = el?.closest(
        "[data-cursor-label], a, button, [role='tab'], [data-code-panel], pre",
      ) as HTMLElement | null;

      const nextHover = Boolean(interactive);
      const nextLabel = interactive?.dataset?.cursorLabel ?? "";

      if (nextHover !== isHovering || nextLabel !== currentLabel) {
        isHovering = nextHover;
        currentLabel = nextLabel;
        labelEl.textContent = currentLabel;
        labelEl.style.opacity = currentLabel ? "1" : "0";
        applyRingStyle();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        document.documentElement.classList.remove("has-custom-cursor");
        dot.style.opacity = "0";
        ring.style.opacity = "0";
        return;
      }

      tx = e.clientX;
      ty = e.clientY;
      dot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%)`;

      if (!initialized) {
        initialized = true;
        rx = tx;
        ry = ty;
        dot.style.opacity = "1";
        ring.style.opacity = "1";
        document.documentElement.classList.add("has-custom-cursor");
      }

      updateTargetState(e.target);
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      isPressed = true;
      applyRingStyle();
    };

    const onUp = () => {
      if (!isPressed) return;
      isPressed = false;
      applyRingStyle();
    };

    const onLeave = () => {
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    };

    const onEnter = () => {
      if (!initialized) return;
      dot.style.opacity = "1";
      ring.style.opacity = "1";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("mouseenter", onEnter);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.documentElement.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("mouseenter", onEnter);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9998] flex h-8 w-8 items-center justify-center rounded-full border border-slate-400/45 opacity-0 transition-[border-color,background-color,opacity] duration-150 will-change-transform"
      >
        <span
          ref={labelRef}
          className="font-mono text-[8px] font-semibold tracking-wider text-sky-300 uppercase opacity-0 transition-opacity duration-150"
        />
      </div>
      <div
        ref={dotRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9999] h-1.5 w-1.5 rounded-full bg-sky-300 opacity-0 transition-opacity duration-150 will-change-transform"
      />
    </>
  );
}
