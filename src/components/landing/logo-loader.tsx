"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type LogoLoaderProps = {
  onEntering?: () => void;
  onComplete?: () => void;
};

const STARTUP_SEEN_KEY = "explain-codebase:startup-seen";
const MIN_DISPLAY_MS = 2800;
const REDUCED_DISPLAY_MS = 500;
const SLOW_FALLBACK_MS = 4800;
const MAX_HARD_TIMEOUT_MS = 7500;
const FADE_DURATION_MS = 560;

type OrbitSpec = {
  rx: number;
  ry: number;
  tilt: number; // ring roll in radians
  inclination: number; // depth pitch scale for z
  speed: number;
  startAngle: number;
  sphereRadius: number;
  sphereHighlight: string;
  sphereMid: string;
  sphereDark: string;
  ringColor: string;
  trailColor: string;
  dashed?: boolean;
};

const ORBITS: OrbitSpec[] = [
  {
    rx: 1.0,
    ry: 0.34,
    tilt: -0.26,
    inclination: 0.92,
    speed: 0.85,
    startAngle: 2.55,
    sphereRadius: 0.082,
    sphereHighlight: "#e0f2fe",
    sphereMid: "#38bdf8",
    sphereDark: "#0369a1",
    ringColor: "rgba(56, 189, 248, 0.55)",
    trailColor: "rgba(125, 211, 252, 0.85)",
  },
  {
    rx: 1.0,
    ry: 0.34,
    tilt: -0.26,
    inclination: 0.92,
    speed: 0.85,
    startAngle: -0.25,
    sphereRadius: 0.068,
    sphereHighlight: "#ede9fe",
    sphereMid: "#818cf8",
    sphereDark: "#4338ca",
    ringColor: "rgba(129, 140, 248, 0.35)",
    trailColor: "rgba(165, 180, 252, 0.82)",
  },
  {
    rx: 0.86,
    ry: 0.42,
    tilt: 0.34,
    inclination: 0.82,
    speed: -0.62,
    startAngle: 3.45,
    sphereRadius: 0.048,
    sphereHighlight: "#f0f9ff",
    sphereMid: "#60a5fa",
    sphereDark: "#1e3a8a",
    ringColor: "rgba(148, 163, 184, 0.24)",
    trailColor: "rgba(96, 165, 250, 0.72)",
    dashed: true,
  },
];

type StarParticle = {
  xFrac: number;
  yFrac: number;
  size: number;
  layer: 0 | 1 | 2; // 0: distant fine, 1: bright twinkle, 2: soft foreground bokeh
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
  color: string;
  rgb: string;
};

// Deterministic pseudo-random (Golden ratio / Weyl sequence) so layout is organic without SSR mismatch or grid repetition
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const SPACE_COLORS = [
  { hex: "#f0f9ff", rgb: "240, 249, 255" },
  { hex: "#bae6fd", rgb: "186, 230, 253" },
  { hex: "#7dd3fc", rgb: "125, 211, 252" },
  { hex: "#c7d2fe", rgb: "199, 210, 254" },
  { hex: "#a5b4fc", rgb: "165, 180, 252" },
];

const STAR_PARTICLES: StarParticle[] = Array.from({ length: 240 }, (_, i) => {
  const layer: 0 | 1 | 2 = i < 180 ? 0 : i < 224 ? 1 : 2;
  const c = SPACE_COLORS[i % SPACE_COLORS.length];
  return {
    xFrac: seeded(i, 1),
    yFrac: seeded(i, 2),
    size:
      layer === 0
        ? 0.55 + seeded(i, 3) * 0.9
        : layer === 1
          ? 1.3 + seeded(i, 3) * 1.1
          : 5.5 + seeded(i, 3) * 8.0,
    layer,
    baseAlpha:
      layer === 0
        ? 0.24 + seeded(i, 4) * 0.48
        : layer === 1
          ? 0.55 + seeded(i, 4) * 0.4
          : 0.05 + seeded(i, 4) * 0.08,
    twinkleSpeed: 0.9 + seeded(i, 5) * 1.6,
    phase: seeded(i, 6) * Math.PI * 2,
    color: c.hex,
    rgb: c.rgb,
  };
});

function buildSpaceBackdropCache(
  vw: number,
  vh: number,
  dpr: number,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const off = document.createElement("canvas");
  off.width = Math.max(1, Math.round(vw * dpr));
  off.height = Math.max(1, Math.round(vh * dpr));
  const ctx = off.getContext("2d");
  if (!ctx) return null;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Deep midnight-navy to near-black space foundation
  const baseGrad = ctx.createRadialGradient(
    vw * 0.5,
    vh * 0.42,
    vw * 0.05,
    vw * 0.5,
    vh * 0.48,
    Math.max(vw, vh) * 0.85,
  );
  baseGrad.addColorStop(0, "#071026");
  baseGrad.addColorStop(0.45, "#040919");
  baseGrad.addColorStop(1, "#010308");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, vw, vh);

  // 2. Broad layered nebula clouds (top-left cyan ridge, top-right indigo/violet spiral haze, corner dust)
  const nebulae: Array<{
    x: number;
    y: number;
    rx: number;
    ry: number;
    rot: number;
    c0: string;
    c1: string;
  }> = [
    // Top-left cyan/sapphire nebula complex
    {
      x: vw * 0.14,
      y: vh * 0.18,
      rx: vw * 0.34,
      ry: vh * 0.26,
      rot: -0.35,
      c0: "rgba(14, 165, 233, 0.19)",
      c1: "rgba(30, 64, 175, 0.09)",
    },
    {
      x: vw * 0.24,
      y: vh * 0.26,
      rx: vw * 0.22,
      ry: vh * 0.16,
      rot: 0.25,
      c0: "rgba(56, 189, 248, 0.14)",
      c1: "rgba(59, 130, 246, 0.05)",
    },
    // Top-right violet/indigo nebula & distant galaxy glow
    {
      x: vw * 0.84,
      y: vh * 0.2,
      rx: vw * 0.3,
      ry: vh * 0.24,
      rot: 0.42,
      c0: "rgba(99, 102, 241, 0.18)",
      c1: "rgba(139, 92, 246, 0.08)",
    },
    {
      x: vw * 0.78,
      y: vh * 0.16,
      rx: vw * 0.16,
      ry: vh * 0.11,
      rot: -0.28,
      c0: "rgba(167, 139, 250, 0.14)",
      c1: "rgba(56, 189, 248, 0.04)",
    },
    // Lower side cosmic dust wisps
    {
      x: vw * 0.1,
      y: vh * 0.68,
      rx: vw * 0.28,
      ry: vh * 0.2,
      rot: 0.3,
      c0: "rgba(37, 99, 235, 0.13)",
      c1: "rgba(99, 102, 241, 0.04)",
    },
    {
      x: vw * 0.9,
      y: vh * 0.66,
      rx: vw * 0.28,
      ry: vh * 0.22,
      rot: -0.32,
      c0: "rgba(124, 58, 237, 0.12)",
      c1: "rgba(14, 165, 233, 0.05)",
    },
  ];

  for (const n of nebulae) {
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot);
    ctx.scale(1, n.ry / Math.max(1, n.rx));
    const g = ctx.createRadialGradient(0, 0, n.rx * 0.04, 0, 0, n.rx);
    g.addColorStop(0, n.c0);
    g.addColorStop(0.5, n.c1);
    g.addColorStop(1, "rgba(2, 5, 13, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, n.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Faint distant spiral galaxy hint in upper-right quadrant (like concept image)
  if (vw >= 480) {
    ctx.save();
    const gx = vw * 0.86;
    const gy = vh * 0.17;
    const gr = Math.min(vw, vh) * 0.095;
    ctx.translate(gx, gy);
    ctx.rotate(-0.45);
    ctx.scale(1, 0.52);

    const coreG = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
    coreG.addColorStop(0, "rgba(224, 242, 254, 0.26)");
    coreG.addColorStop(0.28, "rgba(165, 180, 252, 0.13)");
    coreG.addColorStop(1, "rgba(2, 5, 13, 0)");
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, Math.PI * 2);
    ctx.fill();

    // Subtle spiral arms
    ctx.strokeStyle = "rgba(165, 180, 252, 0.12)";
    ctx.lineWidth = 1.6;
    for (let arm = 0; arm < 2; arm++) {
      ctx.beginPath();
      for (let s = 0; s < 36; s++) {
        const theta = s * 0.22 + arm * Math.PI;
        const rad = (s / 36) * gr * 1.15;
        const px = Math.cos(theta) * rad;
        const py = Math.sin(theta) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Soft feathered cosmic haze wisps (using stretched radial gradients — no hard stroke bands)
  ctx.save();
  const wisps: Array<{ x: number; y: number; rx: number; ry: number; rot: number; color: string }> = [
    { x: vw * 0.18, y: vh * 0.16, rx: vw * 0.28, ry: vh * 0.09, rot: -0.22, color: "rgba(56, 189, 248, 0.075)" },
    { x: vw * 0.24, y: vh * 0.52, rx: vw * 0.24, ry: vh * 0.07, rot: 0.18, color: "rgba(96, 165, 250, 0.055)" },
    { x: vw * 0.78, y: vh * 0.36, rx: vw * 0.26, ry: vh * 0.08, rot: -0.18, color: "rgba(139, 92, 246, 0.065)" },
    { x: vw * 0.82, y: vh * 0.68, rx: vw * 0.25, ry: vh * 0.075, rot: 0.24, color: "rgba(99, 102, 241, 0.055)" },
  ];
  for (const ws of wisps) {
    ctx.save();
    ctx.translate(ws.x, ws.y);
    ctx.rotate(ws.rot);
    ctx.scale(1, ws.ry / Math.max(1, ws.rx));
    const wg = ctx.createRadialGradient(0, 0, 0, 0, 0, ws.rx);
    wg.addColorStop(0, ws.color);
    wg.addColorStop(0.55, ws.color.replace(/0\.\d+\)/, "0.02)"));
    wg.addColorStop(1, "rgba(2, 5, 13, 0)");
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, ws.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Micro-dust flecks clustered along upper-left & upper-right nebulae
  for (let d = 0; d < 110; d++) {
    const isLeft = d % 2 === 0;
    const dx = isLeft
      ? vw * (0.04 + seeded(d, 11) * 0.36)
      : vw * (0.62 + seeded(d, 11) * 0.34);
    const dy = vh * (0.04 + seeded(d, 12) * 0.44);
    const r = 0.4 + seeded(d, 13) * 0.65;
    ctx.fillStyle = isLeft
      ? `rgba(186, 230, 253, ${(0.07 + seeded(d, 14) * 0.2).toFixed(2)})`
      : `rgba(199, 210, 254, ${(0.07 + seeded(d, 14) * 0.2).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Integrated Distant Planetary Horizon & Atmospheric Limb (bottom of viewport)
  const planetR = Math.max(vw * 1.1, vh * 1.45);
  const horizonHeight = Math.min(vh * 0.16, 145);
  const planetCx = vw * 0.5;
  const planetCy = vh - horizonHeight + planetR;

  // Soft outer atmospheric bloom fading gradually from planet limb into space
  const atmoGlow = ctx.createRadialGradient(
    planetCx,
    planetCy,
    planetR - 4,
    planetCx,
    planetCy,
    planetR + Math.max(70, vh * 0.14),
  );
  atmoGlow.addColorStop(0, "rgba(56, 189, 248, 0.34)");
  atmoGlow.addColorStop(0.22, "rgba(59, 130, 246, 0.16)");
  atmoGlow.addColorStop(0.55, "rgba(99, 102, 241, 0.06)");
  atmoGlow.addColorStop(1, "rgba(2, 5, 13, 0)");
  ctx.fillStyle = atmoGlow;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR + Math.max(70, vh * 0.14), 0, Math.PI * 2);
  ctx.fill();

  // Planet surface & subtle atmospheric surface detail clipped to sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR, 0, Math.PI * 2);
  ctx.clip();

  const surfaceGrad = ctx.createRadialGradient(
    planetCx,
    planetCy - planetR * 0.96,
    planetR * 0.02,
    planetCx,
    planetCy - planetR * 0.4,
    planetR * 0.85,
  );
  surfaceGrad.addColorStop(0, "#0b2447");
  surfaceGrad.addColorStop(0.18, "#051026");
  surfaceGrad.addColorStop(0.5, "#020612");
  surfaceGrad.addColorStop(1, "#010308");
  ctx.fillStyle = surfaceGrad;
  ctx.fillRect(0, vh - horizonHeight - 20, vw, horizonHeight + 40);

  // Subtle curved cloud / surface wisps along the planetary limb
  const limbBands: Array<{ ox: number; oy: number; rx: number; color: string }> = [
    { ox: -0.14, oy: 0.04, rx: 0.24, color: "rgba(56, 189, 248, 0.12)" },
    { ox: 0.16, oy: 0.06, rx: 0.22, color: "rgba(139, 92, 246, 0.12)" },
    { ox: 0.0, oy: 0.02, rx: 0.32, color: "rgba(186, 230, 253, 0.1)" },
  ];
  for (const b of limbBands) {
    const bx = planetCx + vw * b.ox;
    const by = vh - horizonHeight + vh * b.oy;
    const br = vw * b.rx;
    const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bg.addColorStop(0, b.color);
    bg.addColorStop(1, "rgba(2, 5, 13, 0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * 0.32, b.ox * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny horizon surface light clusters (city/energy specks near upper curve)
  for (let p = 0; p < 48; p++) {
    const spread = (seeded(p, 21) - 0.5) * vw * 0.88;
    const px = planetCx + spread;
    const curveY =
      planetCy - Math.sqrt(Math.max(0, planetR * planetR - spread * spread));
    const py = curveY + 4 + seeded(p, 22) * (horizonHeight * 0.55);
    const pr = 0.6 + seeded(p, 23) * 0.9;
    ctx.fillStyle =
      p % 3 === 0
        ? `rgba(165, 180, 252, ${(0.12 + seeded(p, 24) * 0.26).toFixed(2)})`
        : `rgba(125, 211, 252, ${(0.12 + seeded(p, 24) * 0.26).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft sunlit rim highlight along top of planetary horizon (fades gently at sides)
  const rimGrad = ctx.createLinearGradient(0, 0, vw, 0);
  rimGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
  rimGrad.addColorStop(0.25, "rgba(56, 189, 248, 0.25)");
  rimGrad.addColorStop(0.5, "rgba(186, 230, 253, 0.55)");
  rimGrad.addColorStop(0.75, "rgba(165, 180, 252, 0.25)");
  rimGrad.addColorStop(1, "rgba(165, 180, 252, 0)");
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(planetCx, planetCy, planetR, Math.PI * 1.25, Math.PI * 1.75);
  ctx.stroke();

  return off;
}

function shouldShowStartupLoader(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const navEntries = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    const navType = navEntries[0]?.type;
    if (navType === "reload") return true;
    return !window.sessionStorage.getItem(STARTUP_SEEN_KEY);
  } catch {
    return true;
  }
}

type Vec3 = { x: number; y: number; z: number };

function projectPoint3D(
  p: Vec3,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rz: number,
  persp = 620,
): { x: number; y: number; z: number; scale: number } {
  // Rotate X
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const y1 = p.y * cosX - p.z * sinX;
  const z1 = p.y * sinX + p.z * cosX;
  const x1 = p.x;

  // Rotate Y
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x2 = x1 * cosY + z1 * sinY;
  const z2 = -x1 * sinY + z1 * cosY;
  const y2 = y1;

  // Rotate Z
  const cosZ = Math.cos(rz);
  const sinZ = Math.sin(rz);
  const x3 = x2 * cosZ - y2 * sinZ;
  const y3 = x2 * sinZ + y2 * cosZ;

  const scale = persp / Math.max(160, persp - z2);
  return {
    x: cx + x3 * scale,
    y: cy + y3 * scale,
    z: z2,
    scale,
  };
}

function getHexagonVertices(radius: number, z: number): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i < 6; i++) {
    // Pointy-top symmetrical hexagon (-PI/2 starts at top vertex)
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    pts.push({
      x: Math.cos(a) * radius,
      y: Math.sin(a) * radius,
      z,
    });
  }
  return pts;
}

export function LogoLoader({ onEntering, onComplete }: LogoLoaderProps) {
  const [phase, setPhase] = useState<"checking" | "active" | "fading" | "done">(
    "checking",
  );
  const [appReady, setAppReady] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [brandVisible, setBrandVisible] = useState(false);
  const [progress, setProgress] = useState(12);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const onEnteringRef = useRef(onEntering);
  const onCompleteRef = useRef(onComplete);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    onEnteringRef.current = onEntering;
    onCompleteRef.current = onComplete;
  }, [onEntering, onComplete]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const beginFadeOut = useCallback(() => {
    try {
      window.sessionStorage.setItem(STARTUP_SEEN_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setProgress(100);
    setPhase((prev) => (prev === "active" ? "fading" : prev));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isReduced = mq.matches;
    queueMicrotask(() => setReducedMotion(isReduced));

    if (!shouldShowStartupLoader()) {
      queueMicrotask(() => {
        setPhase("done");
        onEnteringRef.current?.();
        onCompleteRef.current?.();
      });
      return;
    }

    queueMicrotask(() => setPhase("active"));

    const brandTimer = window.setTimeout(
      () => setBrandVisible(true),
      isReduced ? 0 : 320,
    );

    const progressTimers: number[] = [];
    if (isReduced) {
      queueMicrotask(() => setProgress(100));
    } else {
      const steps: Array<[number, number]> = [
        [240, 28],
        [620, 48],
        [1100, 68],
        [1650, 82],
        [2200, 94],
      ];
      for (const [delay, pct] of steps) {
        progressTimers.push(window.setTimeout(() => setProgress(pct), delay));
      }
    }

    const minTimer = window.setTimeout(
      () => setMinElapsed(true),
      isReduced ? REDUCED_DISPLAY_MS : MIN_DISPLAY_MS,
    );
    const slowTimer = window.setTimeout(
      () => setSlowLoading(true),
      SLOW_FALLBACK_MS,
    );
    const hardTimer = window.setTimeout(() => {
      setAppReady(true);
      setMinElapsed(true);
      beginFadeOut();
    }, MAX_HARD_TIMEOUT_MS);

    let onLoad: (() => void) | null = null;
    if (document.readyState === "complete") {
      queueMicrotask(() => setAppReady(true));
    } else {
      onLoad = () => setAppReady(true);
      window.addEventListener("load", onLoad, { once: true });
    }

    return () => {
      window.clearTimeout(brandTimer);
      for (const id of progressTimers) window.clearTimeout(id);
      window.clearTimeout(minTimer);
      window.clearTimeout(slowTimer);
      window.clearTimeout(hardTimer);
      if (onLoad) window.removeEventListener("load", onLoad);
    };
  }, [beginFadeOut]);

  useEffect(() => {
    if (phase === "active" && appReady && minElapsed) {
      queueMicrotask(() => beginFadeOut());
    }
  }, [phase, appReady, minElapsed, beginFadeOut]);

  useEffect(() => {
    if (phase !== "fading") return;
    onEnteringRef.current?.();
    const timer = window.setTimeout(() => {
      setPhase("done");
      onCompleteRef.current?.();
    }, FADE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const shouldRunCanvas = phase === "active" || phase === "fading";

  // Full-Viewport Layered Space Environment Backdrop (Cached Nebulae & Horizon + Drifting Stars)
  useEffect(() => {
    if (!shouldRunCanvas || typeof window === "undefined") return;
    const bgCanvas = bgCanvasRef.current;
    if (!bgCanvas) return;
    const ctx = bgCanvas.getContext("2d");
    if (!ctx) return;

    let vw = window.innerWidth || 1280;
    let vh = window.innerHeight || 720;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let cache: HTMLCanvasElement | null = null;

    const syncBgSize = () => {
      vw = Math.max(1, window.innerWidth || 1280);
      vh = Math.max(1, window.innerHeight || 720);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      bgCanvas.width = Math.round(vw * dpr);
      bgCanvas.height = Math.round(vh * dpr);
      cache = buildSpaceBackdropCache(vw, vh, dpr);
    };
    syncBgSize();

    const startMs = performance.now();
    let rafId = 0;

    const drawBgFrame = (now: number) => {
      const isReduced = reducedRef.current;
      const t = isReduced ? 0 : (now - startMs) / 1000;
      const isMobile = vw < 768;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (cache) {
        ctx.drawImage(cache, 0, 0, vw, vh);
      } else {
        ctx.clearRect(0, 0, vw, vh);
      }

      // Gentle drifting cosmic haze puffs on side quadrants
      if (!isReduced) {
        const drift1X = vw * 0.22 + Math.sin(t * 0.22) * vw * 0.04;
        const drift1Y = vh * 0.28 + Math.cos(t * 0.18) * vh * 0.03;
        const g1 = ctx.createRadialGradient(
          drift1X,
          drift1Y,
          0,
          drift1X,
          drift1Y,
          vw * 0.24,
        );
        g1.addColorStop(0, "rgba(56, 189, 248, 0.055)");
        g1.addColorStop(1, "rgba(2, 5, 13, 0)");
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.arc(drift1X, drift1Y, vw * 0.24, 0, Math.PI * 2);
        ctx.fill();

        const drift2X = vw * 0.78 + Math.cos(t * 0.2) * vw * 0.04;
        const drift2Y = vh * 0.34 + Math.sin(t * 0.17) * vh * 0.035;
        const g2 = ctx.createRadialGradient(
          drift2X,
          drift2Y,
          0,
          drift2X,
          drift2Y,
          vw * 0.22,
        );
        g2.addColorStop(0, "rgba(129, 140, 248, 0.05)");
        g2.addColorStop(1, "rgba(2, 5, 13, 0)");
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(drift2X, drift2Y, vw * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // Multi-depth drifting stars & foreground particles
      const step = isMobile ? 2 : 1;
      for (let i = 0; i < STAR_PARTICLES.length; i += step) {
        const p = STAR_PARTICLES[i];
        const speedMul = p.layer === 0 ? 1.8 : p.layer === 1 ? 3.4 : 7.5;
        const x =
          (((p.xFrac * vw + t * speedMul) % vw) + vw) % vw;
        const y =
          (((p.yFrac * vh - t * speedMul * 0.45) % vh) + vh) % vh;

        if (p.layer === 2) {
          // Softly blurred foreground particle mote
          const alpha =
            p.baseAlpha * (0.7 + 0.3 * Math.sin(t * p.twinkleSpeed + p.phase));
          const fg = ctx.createRadialGradient(x, y, 0, x, y, p.size);
          fg.addColorStop(0, `rgba(${p.rgb}, ${alpha.toFixed(3)})`);
          fg.addColorStop(1, "rgba(2, 5, 13, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(x, y, p.size, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        const twinkle = isReduced
          ? 1
          : 0.55 + 0.45 * Math.sin(t * p.twinkleSpeed + p.phase);
        const alpha = p.baseAlpha * twinkle;

        if (p.layer === 1) {
          // Subtle glow halo + tiny glint on brightest stars
          ctx.fillStyle = `rgba(${p.rgb}, ${(alpha * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, p.size * 3.1, 0, Math.PI * 2);
          ctx.fill();

          if (i % 5 === 0) {
            ctx.strokeStyle = `rgba(${p.rgb}, ${(alpha * 0.45).toFixed(3)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(x - p.size * 2.6, y);
            ctx.lineTo(x + p.size * 2.6, y);
            ctx.moveTo(x, y - p.size * 2.6);
            ctx.lineTo(x, y + p.size * 2.6);
            ctx.stroke();
          }
        }

        ctx.fillStyle = `rgba(${p.rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tickBg = (now: number) => {
      drawBgFrame(now);
      if (!reducedRef.current) {
        rafId = requestAnimationFrame(tickBg);
      } else {
        rafId = 0;
      }
    };

    window.addEventListener("resize", syncBgSize, { passive: true });
    drawBgFrame(startMs);
    if (!reducedRef.current) {
      rafId = requestAnimationFrame(tickBg);
    }

    return () => {
      window.removeEventListener("resize", syncBgSize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [shouldRunCanvas, reducedMotion]);

  // Bounded 3D-Projected Hexagonal Glass Core & Orbital Spheres Canvas
  useEffect(() => {
    if (!shouldRunCanvas || typeof window === "undefined") return;
    const host = stageRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = Math.max(200, host.clientWidth || 420);
    let h = Math.max(180, host.clientHeight || 300);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      w = Math.max(200, host.clientWidth || 420);
      h = Math.max(180, host.clientHeight || 300);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    syncSize();

    const startMs = performance.now();
    let rafId = 0;

    const getOrbitPoint = (
      orbit: OrbitSpec,
      angle: number,
      baseR: number,
      cx: number,
      cy: number,
    ) => {
      const lx = Math.cos(angle) * orbit.rx * baseR;
      const ly = Math.sin(angle) * orbit.ry * baseR;
      const cosT = Math.cos(orbit.tilt);
      const sinT = Math.sin(orbit.tilt);
      const sx = lx * cosT - ly * sinT;
      const sy = lx * sinT + ly * cosT;
      const sz = Math.sin(angle) * baseR * 0.46 * orbit.inclination;
      const depthScale = 640 / (640 - sz);
      return {
        x: cx + sx * depthScale,
        y: cy + sy * depthScale,
        z: sz,
        scale: depthScale,
      };
    };

    const drawOrbitHalf = (
      orbit: OrbitSpec,
      baseR: number,
      cx: number,
      cy: number,
      isFront: boolean,
      alphaMul: number,
    ) => {
      ctx.save();
      ctx.globalAlpha = alphaMul;
      ctx.strokeStyle = orbit.ringColor;
      ctx.lineWidth = orbit.dashed ? 1.0 : 1.35;
      if (orbit.dashed) ctx.setLineDash([4, 5]);

      const steps = 72;
      let drawing = false;
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const pt = getOrbitPoint(orbit, a, baseR, cx, cy);
        const matches = isFront ? pt.z >= 0 : pt.z < 0;
        if (matches) {
          if (!drawing) {
            ctx.moveTo(pt.x, pt.y);
            drawing = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else if (drawing) {
          ctx.stroke();
          ctx.beginPath();
          drawing = false;
        }
      }
      if (drawing) ctx.stroke();
      ctx.restore();
    };

    const drawSphereAndTrail = (
      orbit: OrbitSpec,
      angle: number,
      baseR: number,
      cx: number,
      cy: number,
      isFront: boolean,
      alphaMul: number,
    ) => {
      const head = getOrbitPoint(orbit, angle, baseR, cx, cy);
      if ((isFront && head.z < 0) || (!isFront && head.z >= 0)) return;

      // Subtle curved light trail behind sphere
      const dir = orbit.speed >= 0 ? 1 : -1;
      const trailSteps = 14;
      ctx.save();
      for (let k = 1; k <= trailSteps; k++) {
        const a0 = angle - dir * ((k - 1) * 0.045);
        const a1 = angle - dir * (k * 0.045);
        const p0 = getOrbitPoint(orbit, a0, baseR, cx, cy);
        const p1 = getOrbitPoint(orbit, a1, baseR, cx, cy);
        const fade = (1 - k / (trailSteps + 1)) * 0.85 * alphaMul;
        ctx.strokeStyle = orbit.trailColor;
        ctx.globalAlpha = fade;
        ctx.lineWidth = Math.max(0.8, (1 - k / trailSteps) * 2.4);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      // Dimensional shaded sphere
      const r = orbit.sphereRadius * baseR * head.scale;
      const depthDim = head.z < 0 ? 0.72 : 1.0;
      ctx.globalAlpha = alphaMul * depthDim;

      // Outer subtle glow
      const halo = ctx.createRadialGradient(head.x, head.y, r * 0.2, head.x, head.y, r * 2.2);
      halo.addColorStop(0, orbit.trailColor);
      halo.addColorStop(1, "rgba(2, 6, 23, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(head.x, head.y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 3D sphere shading gradient (upper-left key light)
      const grad = ctx.createRadialGradient(
        head.x - r * 0.34,
        head.y - r * 0.34,
        r * 0.12,
        head.x,
        head.y,
        r,
      );
      grad.addColorStop(0, orbit.sphereHighlight);
      grad.addColorStop(0.45, orbit.sphereMid);
      grad.addColorStop(1, orbit.sphereDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(head.x, head.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const isReduced = reducedRef.current;
      const t = isReduced ? 0.6 : (now - startMs) / 1000;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Safe framing unit derived from smallest viewport dimension inside stage
      const minDim = Math.min(w * 0.86, h * 0.92);
      const hexR = minDim * 0.36;
      const orbitBaseR = Math.min(w * 0.44, minDim * 0.64);
      const cx = w * 0.5;

      // Smooth choreographed intro
      const coreIntro = isReduced ? 1 : Math.min(1, Math.max(0, (t - 0.06) / 0.65));
      const coreEase = 1 - Math.pow(1 - coreIntro, 3);
      const orbitIntro = isReduced ? 1 : Math.min(1, Math.max(0, (t - 0.24) / 0.68));
      const orbitEase = 1 - Math.pow(1 - orbitIntro, 3);

      const floatY = isReduced ? 0 : Math.sin(t * 1.15) * 4.5;
      const cy = h * 0.5 + floatY;

      // Restrained, symmetrical 3D tilt/rotation of the Hexagonal Glass Core
      const ry = isReduced ? 0.16 : Math.sin(t * 0.82) * 0.28;
      const rx = isReduced ? -0.1 : Math.cos(t * 0.65) * 0.15 - 0.06;
      const rz = isReduced ? 0 : Math.sin(t * 0.48) * 0.045;

      // Soft ambient backdrop halo behind core
      ctx.save();
      ctx.globalAlpha = coreEase * 0.85;
      const bgGlow = ctx.createRadialGradient(cx, cy, hexR * 0.2, cx, cy, hexR * 1.85);
      bgGlow.addColorStop(0, "rgba(56, 189, 248, 0.22)");
      bgGlow.addColorStop(0.5, "rgba(99, 102, 241, 0.12)");
      bgGlow.addColorStop(1, "rgba(2, 6, 23, 0)");
      ctx.fillStyle = bgGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, hexR * 1.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 1. BACK ORBITAL RINGS & BACK SPHERES (z < 0)
      for (const orb of ORBITS) {
        drawOrbitHalf(orb, orbitBaseR, cx, cy, false, orbitEase);
      }
      for (const orb of ORBITS) {
        const a = orb.startAngle + t * orb.speed;
        drawSphereAndTrail(orb, a, orbitBaseR, cx, cy, false, orbitEase);
      }

      // 2. SYMMETRICAL HEXAGONAL GLASS CORE
      const scaleMul = 0.72 + 0.28 * coreEase;
      const outerR = hexR * scaleMul;
      const bezelR = outerR * 0.78;
      const badgeR = outerR * 0.44;
      const depthFront = outerR * 0.14;
      const depthBack = -outerR * 0.26;

      const frontOuter = getHexagonVertices(outerR, depthFront).map((v) =>
        projectPoint3D(v, cx, cy, rx, ry, rz),
      );
      const backOuter = getHexagonVertices(outerR * 0.94, depthBack).map((v) =>
        projectPoint3D(v, cx, cy, rx, ry, rz),
      );
      const frontInner = getHexagonVertices(bezelR, depthFront * 1.18).map((v) =>
        projectPoint3D(v, cx, cy, rx, ry, rz),
      );
      const badgePts = getHexagonVertices(badgeR, depthFront * 1.35).map((v) =>
        projectPoint3D(v, cx, cy, rx, ry, rz),
      );

      ctx.save();
      ctx.globalAlpha = coreEase;

      // Translucent back crystal plate
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(backOuter[i].x, backOuter[i].y);
        else ctx.lineTo(backOuter[i].x, backOuter[i].y);
      }
      ctx.closePath();
      const backGrad = ctx.createLinearGradient(cx - outerR, cy, cx + outerR, cy);
      backGrad.addColorStop(0, "rgba(14, 165, 233, 0.12)");
      backGrad.addColorStop(0.5, "rgba(15, 23, 42, 0.48)");
      backGrad.addColorStop(1, "rgba(139, 92, 246, 0.16)");
      ctx.fillStyle = backGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Side depth ribs connecting back to front
      ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(backOuter[i].x, backOuter[i].y);
        ctx.lineTo(frontOuter[i].x, frontOuter[i].y);
        ctx.stroke();
      }

      // 6 frosted glass bevel facets (cyan left -> blue center -> violet right)
      const facetTints = [
        "rgba(125, 211, 252, 0.16)", // top-right
        "rgba(139, 92, 246, 0.24)",  // right (violet)
        "rgba(99, 102, 241, 0.22)",  // bottom-right (indigo)
        "rgba(56, 189, 248, 0.22)",  // bottom-left (electric cyan)
        "rgba(14, 165, 233, 0.18)",  // left (cyan)
        "rgba(186, 230, 253, 0.2)",  // top-left (specular ice)
      ];

      for (let i = 0; i < 6; i++) {
        const next = (i + 1) % 6;
        ctx.beginPath();
        ctx.moveTo(frontOuter[i].x, frontOuter[i].y);
        ctx.lineTo(frontOuter[next].x, frontOuter[next].y);
        ctx.lineTo(frontInner[next].x, frontInner[next].y);
        ctx.lineTo(frontInner[i].x, frontInner[i].y);
        ctx.closePath();
        ctx.fillStyle = facetTints[i];
        ctx.fill();
        ctx.strokeStyle = "rgba(186, 230, 253, 0.26)";
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Crisp bevel ridge connecting outer vertex to inner hexagon vertex
        ctx.beginPath();
        ctx.moveTo(frontOuter[i].x, frontOuter[i].y);
        ctx.lineTo(frontInner[i].x, frontInner[i].y);
        ctx.strokeStyle =
          i === 0 || i === 5
            ? "rgba(224, 242, 254, 0.55)"
            : "rgba(125, 211, 252, 0.34)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      // Outer hexagonal perimeter rim (cyan -> electric blue -> violet gradient)
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(frontOuter[i].x, frontOuter[i].y);
        else ctx.lineTo(frontOuter[i].x, frontOuter[i].y);
      }
      ctx.closePath();
      const rimGrad = ctx.createLinearGradient(
        cx - outerR,
        cy + outerR * 0.5,
        cx + outerR,
        cy - outerR * 0.5,
      );
      rimGrad.addColorStop(0, "rgba(125, 211, 252, 0.95)");
      rimGrad.addColorStop(0.5, "rgba(224, 242, 254, 0.85)");
      rimGrad.addColorStop(1, "rgba(167, 139, 250, 0.95)");
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 1.85;
      ctx.stroke();

      // Inner luminous hexagonal code badge
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(badgePts[i].x, badgePts[i].y);
        else ctx.lineTo(badgePts[i].x, badgePts[i].y);
      }
      ctx.closePath();
      const badgeFill = ctx.createLinearGradient(
        cx - badgeR,
        cy - badgeR,
        cx + badgeR,
        cy + badgeR,
      );
      badgeFill.addColorStop(0, "rgba(14, 116, 144, 0.65)");
      badgeFill.addColorStop(0.5, "rgba(30, 58, 138, 0.72)");
      badgeFill.addColorStop(1, "rgba(91, 33, 182, 0.65)");
      ctx.fillStyle = badgeFill;
      ctx.fill();
      ctx.strokeStyle = "rgba(186, 230, 253, 0.82)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Luminous `</>` code mark inside badge (follows gentle 3D plane tilt)
      const centerP = projectPoint3D(
        { x: 0, y: 0, z: depthFront * 1.4 },
        cx,
        cy,
        rx,
        ry,
        rz,
      );
      const pulseGlow = isReduced ? 0.92 : 0.84 + Math.sin(t * 2.4) * 0.14;
      ctx.save();
      ctx.translate(centerP.x, centerP.y);
      ctx.rotate(rz);
      ctx.scale(Math.cos(ry) * centerP.scale, Math.cos(rx) * centerP.scale);
      ctx.font = `700 ${Math.round(badgeR * 0.62)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(125, 211, 252, 0.85)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = `rgba(240, 249, 255, ${pulseGlow})`;
      ctx.fillText("</>", 0, 1);
      ctx.restore();

      ctx.restore();

      // 3. FRONT ORBITAL RINGS & FRONT SPHERES (z >= 0)
      for (const orb of ORBITS) {
        drawOrbitHalf(orb, orbitBaseR, cx, cy, true, orbitEase);
      }
      for (const orb of ORBITS) {
        const a = orb.startAngle + t * orb.speed;
        drawSphereAndTrail(orb, a, orbitBaseR, cx, cy, true, orbitEase);
      }
    };

    const tick = (now: number) => {
      drawFrame(now);
      if (!reducedRef.current) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncSize);
      ro.observe(host);
    }
    window.addEventListener("resize", syncSize, { passive: true });

    drawFrame(startMs);
    if (!reducedRef.current) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener("resize", syncSize);
      ro?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [shouldRunCanvas, reducedMotion]);

  if (phase === "checking" || phase === "done") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Explain Codebase"
      data-startup-loader={phase}
      className={`fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#02050d] p-4 transition-[opacity,transform,filter] duration-[560ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform,filter] sm:p-8 ${
        phase === "fading"
          ? "pointer-events-none scale-[1.02] opacity-0 blur-[5px]"
          : "scale-100 opacity-100 blur-0"
      }`}
    >
      {/* Layered Deep-Space Nebula, Multi-Depth Stars & Planetary Horizon Canvas */}
      <canvas
        ref={bgCanvasRef}
        aria-hidden="true"
        data-loader-space-bg="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Centered Safe Composition Container (unclipped on all screen sizes) */}
      <div className="relative z-10 flex max-h-full w-full max-w-[560px] flex-col items-center justify-center gap-3">
        {/* Bounded Hexagonal Glass Core & Orbital Spheres Stage */}
        <div
          ref={stageRef}
          aria-hidden="true"
          data-loader-stage="true"
          className="h-[min(56vw,46vh,310px)] w-[min(90vw,74vh,460px)] shrink-0 overflow-hidden"
        >
          <canvas ref={canvasRef} className="h-full w-full" />
        </div>

        {/* Product Title, Tagline & Refined Progress Indicator */}
        <div
          className={`flex flex-col items-center text-center transition-[opacity,transform] duration-500 ease-out ${
            brandVisible || reducedMotion
              ? "translate-y-0 opacity-100"
              : "translate-y-2 opacity-0"
          }`}
        >
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            <span className="text-white">Explain </span>
            <span className="bg-gradient-to-r from-sky-300 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
              Codebase
            </span>
          </h2>

          <p className="mt-1.5 font-mono text-[10px] font-medium tracking-[0.26em] text-slate-400 uppercase sm:text-[11px]">
            Understand · Analyze · Explore
          </p>

          <div className="mt-4 w-56 sm:w-64">
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-sky-400 to-cyan-300 transition-[width] duration-400 ease-out"
                style={{ width: `${reducedMotion ? 100 : progress}%` }}
              />
              {!reducedMotion && (
                <div className="animate-loader-bar absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
              )}
            </div>
            <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-slate-400">
              <span>
                {slowLoading ? "Still preparing workspace…" : "Loading workspace…"}
              </span>
              <span>{reducedMotion ? 100 : progress}%</span>
            </div>
          </div>

          {slowLoading && (
            <button
              type="button"
              onClick={beginFadeOut}
              className="mt-3 rounded-full border border-sky-400/40 bg-sky-400/10 px-4 py-1.5 font-mono text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/20"
            >
              Continue to site
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
