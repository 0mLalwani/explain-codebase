"use client";

import { useEffect, useRef } from "react";

export type BackgroundMood =
  | "repository"
  | "analysis"
  | "understanding"
  | "architecture";

type AmbientBackgroundProps = {
  mood: BackgroundMood;
  reducedMotion: boolean;
};

type PortSide = "top" | "bottom" | "left" | "right";

type EditorLineSpec = {
  text: string;
  tone: "keyword" | "code" | "string" | "comment";
};

type BubbleKind = "editor" | "snippet" | "label";

type BubbleSpec = {
  id: string;
  kind: BubbleKind;
  title: string;
  tag?: string;
  lines?: EditorLineSpec[];
  xPct: number;
  startProgress: number;
  speed: number; // px per second upward
  depth: number;
  scale: number;
  driftAmp: number;
  driftFreq: number;
  rotAmp: number; // radians
  rotFreq: number;
  baseOpacity: number;
  glow?: boolean;
  mood: BackgroundMood;
  mobile: boolean;
};

type ArchNodeSpec = {
  id: string;
  label: string;
  sublabel: string;
  xPct: number;
  yVh: number;
  w: number;
  h: number;
  mood: BackgroundMood;
  mobile: boolean;
};

type ArchEdgeSpec = {
  from: string;
  fromPort: PortSide;
  to: string;
  toPort: PortSide;
  mood: BackgroundMood;
  pulse?: boolean;
};

type LiveArchNode = {
  cx: number;
  cy: number;
  ports: Record<PortSide, { x: number; y: number }>;
  isFocused: boolean;
  isViolet: boolean;
};

function seededSpace(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const BG_SPACE_STARS = Array.from({ length: 76 }, (_, i) => ({
  xPct: seededSpace(i, 1),
  yPct: seededSpace(i, 2),
  radius: i < 62 ? 0.55 + seededSpace(i, 3) * 0.55 : 1.0 + seededSpace(i, 3) * 0.45,
  bright: i >= 62,
  baseAlpha: i < 62 ? 0.1 + seededSpace(i, 4) * 0.18 : 0.24 + seededSpace(i, 4) * 0.2,
  twinkleFreq: 0.7 + seededSpace(i, 5) * 1.1,
  phase: seededSpace(i, 6) * Math.PI * 2,
  rgb: i % 3 === 0 ? "165, 180, 252" : i % 2 === 0 ? "186, 230, 253" : "226, 232, 240",
  mobile: i % 2 === 0,
}));

const BUBBLES: BubbleSpec[] = [
  {
    id: "bub-app",
    kind: "editor",
    title: "src/app.tsx",
    tag: "TSX",
    lines: [
      { text: "import { useCart } from './hooks/useCart';", tone: "keyword" },
      { text: "export function CheckoutPage() {", tone: "code" },
      { text: "  const { items, submit } = useCart();", tone: "code" },
      { text: "  return <Checkout items={items} onPay={submit} />;", tone: "string" },
    ],
    xPct: 0.78,
    startProgress: 0.18,
    speed: 44,
    depth: 1.05,
    scale: 1.0,
    driftAmp: 26,
    driftFreq: 0.52,
    rotAmp: 0.065,
    rotFreq: 0.42,
    baseOpacity: 0.72,
    glow: true,
    mood: "repository",
    mobile: true,
  },
  {
    id: "bub-ast",
    kind: "editor",
    title: "src/lib/parser/ast.ts",
    tag: "AST",
    lines: [
      { text: "const sf = project.getSourceFile(filePath);", tone: "keyword" },
      { text: "const imports = sf.getImportDeclarations();", tone: "code" },
      { text: "return resolveSpecifiers(imports, tsconfig);", tone: "string" },
      { text: "// ts-morph deterministic bindings", tone: "comment" },
    ],
    xPct: 0.14,
    startProgress: 0.56,
    speed: 38,
    depth: 0.96,
    scale: 0.96,
    driftAmp: 22,
    driftFreq: 0.48,
    rotAmp: 0.06,
    rotFreq: 0.36,
    baseOpacity: 0.68,
    glow: true,
    mood: "analysis",
    mobile: false,
  },
  {
    id: "bub-orders",
    kind: "editor",
    title: "src/api/orders/route.ts",
    tag: "API",
    lines: [
      { text: "export async function POST(req: Request) {", tone: "keyword" },
      { text: "  const org = await requireOrgSession(req);", tone: "code" },
      { text: "  return db.orders.insert({ orgId: org.id });", tone: "string" },
      { text: "} // verified Clerk organization", tone: "comment" },
    ],
    xPct: 0.84,
    startProgress: 0.76,
    speed: 48,
    depth: 1.08,
    scale: 0.98,
    driftAmp: 28,
    driftFreq: 0.58,
    rotAmp: 0.07,
    rotFreq: 0.45,
    baseOpacity: 0.7,
    mood: "analysis",
    mobile: true,
  },
  {
    id: "bub-schema",
    kind: "editor",
    title: "src/db/schema.ts",
    tag: "RLS",
    lines: [
      { text: "export const orders = pgTable('orders', {", tone: "keyword" },
      { text: "  id: uuid('id').primaryKey(),", tone: "code" },
      { text: "  organizationId: text('org_id').notNull(),", tone: "string" },
      { text: "}); // guarded by Postgres RLS policy", tone: "comment" },
    ],
    xPct: 0.2,
    startProgress: 0.92,
    speed: 40,
    depth: 1.0,
    scale: 0.94,
    driftAmp: 24,
    driftFreq: 0.44,
    rotAmp: 0.06,
    rotFreq: 0.38,
    baseOpacity: 0.66,
    glow: true,
    mood: "architecture",
    mobile: true,
  },
  {
    id: "bub-snip-dag",
    kind: "snippet",
    title: "dagre-layout.ts",
    tag: "DAG",
    lines: [
      { text: "const blast = walkTransitiveDependents(id);", tone: "keyword" },
      { text: "return computeDagreLayout(folded, blast);", tone: "string" },
    ],
    xPct: 0.64,
    startProgress: 0.42,
    speed: 56,
    depth: 0.88,
    scale: 0.96,
    driftAmp: 30,
    driftFreq: 0.65,
    rotAmp: 0.08,
    rotFreq: 0.5,
    baseOpacity: 0.6,
    mood: "understanding",
    mobile: true,
  },
  {
    id: "bub-snip-sha",
    kind: "snippet",
    title: "ai/explain.ts",
    tag: "SHA",
    lines: [
      { text: "const cached = await findBySha(commitSha);", tone: "keyword" },
      { text: "if (cached) return cached.explanation;", tone: "code" },
    ],
    xPct: 0.34,
    startProgress: 0.28,
    speed: 52,
    depth: 0.85,
    scale: 0.92,
    driftAmp: 26,
    driftFreq: 0.6,
    rotAmp: 0.075,
    rotFreq: 0.46,
    baseOpacity: 0.56,
    glow: true,
    mood: "understanding",
    mobile: false,
  },
  {
    id: "bub-snip-auth",
    kind: "snippet",
    title: "auth/tenant.ts",
    tag: "ORG",
    lines: [
      { text: "const { userId, orgId } = await auth();", tone: "keyword" },
      { text: "if (!orgId) redirect('/sign-in');", tone: "string" },
    ],
    xPct: 0.1,
    startProgress: 0.1,
    speed: 50,
    depth: 0.9,
    scale: 0.94,
    driftAmp: 20,
    driftFreq: 0.55,
    rotAmp: 0.07,
    rotFreq: 0.4,
    baseOpacity: 0.58,
    mood: "architecture",
    mobile: false,
  },
  {
    id: "bub-snip-cart",
    kind: "snippet",
    title: "hooks/useCart.ts",
    tag: "HOOK",
    lines: [
      { text: "const submit = (input: OrderInput) =>", tone: "keyword" },
      { text: "  fetch('/api/orders', { method: 'POST' });", tone: "string" },
    ],
    xPct: 0.9,
    startProgress: 0.64,
    speed: 62,
    depth: 1.12,
    scale: 0.95,
    driftAmp: 22,
    driftFreq: 0.68,
    rotAmp: 0.085,
    rotFreq: 0.52,
    baseOpacity: 0.62,
    mood: "repository",
    mobile: true,
  },
  {
    id: "bub-snip-rls",
    kind: "snippet",
    title: "policies.sql",
    tag: "SQL",
    lines: [
      { text: "CREATE POLICY tenant_isolation ON orders", tone: "keyword" },
      { text: "  USING (org_id = current_org_id());", tone: "string" },
    ],
    xPct: 0.5,
    startProgress: 0.84,
    speed: 46,
    depth: 0.82,
    scale: 0.9,
    driftAmp: 32,
    driftFreq: 0.5,
    rotAmp: 0.06,
    rotFreq: 0.38,
    baseOpacity: 0.5,
    mood: "architecture",
    mobile: false,
  },
  {
    id: "bub-lbl-1",
    kind: "label",
    title: "ts-morph AST",
    tag: "PARSED",
    xPct: 0.56,
    startProgress: 0.14,
    speed: 68,
    depth: 0.78,
    scale: 1.0,
    driftAmp: 28,
    driftFreq: 0.75,
    rotAmp: 0.09,
    rotFreq: 0.6,
    baseOpacity: 0.64,
    glow: true,
    mood: "analysis",
    mobile: true,
  },
  {
    id: "bub-lbl-2",
    kind: "label",
    title: "tsconfig.json",
    tag: "ROOT",
    xPct: 0.25,
    startProgress: 0.46,
    speed: 64,
    depth: 0.74,
    scale: 0.95,
    driftAmp: 24,
    driftFreq: 0.7,
    rotAmp: 0.08,
    rotFreq: 0.55,
    baseOpacity: 0.58,
    mood: "repository",
    mobile: true,
  },
  {
    id: "bub-lbl-3",
    kind: "label",
    title: "O(V + E) graph",
    tag: "DAG",
    xPct: 0.72,
    startProgress: 0.34,
    speed: 72,
    depth: 0.8,
    scale: 0.96,
    driftAmp: 30,
    driftFreq: 0.78,
    rotAmp: 0.095,
    rotFreq: 0.62,
    baseOpacity: 0.62,
    mood: "understanding",
    mobile: false,
  },
  {
    id: "bub-lbl-4",
    kind: "label",
    title: "postgres-rls",
    tag: "RLS",
    xPct: 0.42,
    startProgress: 0.68,
    speed: 60,
    depth: 0.76,
    scale: 0.98,
    driftAmp: 25,
    driftFreq: 0.66,
    rotAmp: 0.08,
    rotFreq: 0.5,
    baseOpacity: 0.58,
    glow: true,
    mood: "architecture",
    mobile: true,
  },
  {
    id: "bub-lbl-5",
    kind: "label",
    title: "requireOrgSession()",
    tag: "AUTH",
    xPct: 0.88,
    startProgress: 0.04,
    speed: 66,
    depth: 0.84,
    scale: 0.95,
    driftAmp: 20,
    driftFreq: 0.72,
    rotAmp: 0.085,
    rotFreq: 0.58,
    baseOpacity: 0.6,
    mood: "architecture",
    mobile: false,
  },
  {
    id: "bub-lbl-6",
    kind: "label",
    title: "SHA-256 cache",
    tag: "HIT",
    xPct: 0.16,
    startProgress: 0.78,
    speed: 70,
    depth: 0.78,
    scale: 0.94,
    driftAmp: 26,
    driftFreq: 0.74,
    rotAmp: 0.09,
    rotFreq: 0.6,
    baseOpacity: 0.56,
    mood: "understanding",
    mobile: false,
  },
];

const ARCH_NODES: ArchNodeSpec[] = [
  { id: "arch-app", label: "src/app.tsx", sublabel: "entry", xPct: 0.76, yVh: 0.24, w: 132, h: 40, mood: "repository", mobile: true },
  { id: "arch-repo", label: "tsconfig.json", sublabel: "aliases", xPct: 0.74, yVh: 0.46, w: 132, h: 40, mood: "repository", mobile: true },
  { id: "arch-parser", label: "parser/ast.ts", sublabel: "ts-morph", xPct: 0.18, yVh: 0.78, w: 136, h: 40, mood: "analysis", mobile: false },
  { id: "arch-orders", label: "orders/route.ts", sublabel: "POST", xPct: 0.82, yVh: 0.96, w: 140, h: 40, mood: "analysis", mobile: true },
  { id: "arch-graph", label: "graph/layout.ts", sublabel: "dagre", xPct: 0.2, yVh: 1.38, w: 140, h: 40, mood: "understanding", mobile: false },
  { id: "arch-ai", label: "ai/explain.ts", sublabel: "SHA cache", xPct: 0.8, yVh: 1.44, w: 136, h: 40, mood: "understanding", mobile: false },
  { id: "arch-auth", label: "auth/tenant.ts", sublabel: "Clerk", xPct: 0.2, yVh: 1.88, w: 136, h: 40, mood: "architecture", mobile: false },
  { id: "arch-rls", label: "postgres-rls", sublabel: "policy", xPct: 0.52, yVh: 1.98, w: 128, h: 40, mood: "architecture", mobile: true },
  { id: "arch-db", label: "db/schema.ts", sublabel: "orders", xPct: 0.82, yVh: 1.94, w: 132, h: 40, mood: "architecture", mobile: true },
];

const ARCH_EDGES: ArchEdgeSpec[] = [
  { from: "arch-app", fromPort: "bottom", to: "arch-repo", toPort: "top", mood: "repository", pulse: true },
  { from: "arch-repo", fromPort: "left", to: "arch-parser", toPort: "top", mood: "analysis", pulse: true },
  { from: "arch-repo", fromPort: "bottom", to: "arch-orders", toPort: "top", mood: "analysis", pulse: true },
  { from: "arch-parser", fromPort: "bottom", to: "arch-graph", toPort: "top", mood: "understanding", pulse: true },
  { from: "arch-orders", fromPort: "bottom", to: "arch-ai", toPort: "top", mood: "understanding" },
  { from: "arch-graph", fromPort: "right", to: "arch-ai", toPort: "left", mood: "understanding", pulse: true },
  { from: "arch-graph", fromPort: "bottom", to: "arch-auth", toPort: "top", mood: "architecture" },
  { from: "arch-auth", fromPort: "right", to: "arch-rls", toPort: "left", mood: "architecture", pulse: true },
  { from: "arch-rls", fromPort: "right", to: "arch-db", toPort: "left", mood: "architecture", pulse: true },
  { from: "arch-orders", fromPort: "bottom", to: "arch-rls", toPort: "top", mood: "architecture", pulse: true },
];

const LINE_CLASSES: Record<EditorLineSpec["tone"], string> = {
  keyword: "text-sky-300",
  code: "text-slate-200",
  string: "text-emerald-300",
  comment: "text-slate-500",
};

const MOOD_GRADIENTS: Record<BackgroundMood, string> = {
  repository:
    "radial-gradient(ellipse 75% 55% at 50% 0%, rgba(56, 189, 248, 0.16), rgba(99, 102, 241, 0.06) 55%, transparent 80%)",
  analysis:
    "radial-gradient(ellipse 70% 55% at 75% 25%, rgba(56, 189, 248, 0.15), rgba(14, 165, 233, 0.06) 55%, transparent 80%)",
  understanding:
    "radial-gradient(ellipse 70% 55% at 25% 30%, rgba(129, 140, 248, 0.16), rgba(56, 189, 248, 0.05) 55%, transparent 80%)",
  architecture:
    "radial-gradient(ellipse 75% 60% at 50% 80%, rgba(45, 212, 191, 0.14), rgba(56, 189, 248, 0.06) 55%, transparent 80%)",
};

const GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

function getBezierControlPoints(
  p0: { x: number; y: number },
  fromPort: PortSide,
  p1: { x: number; y: number },
  toPort: PortSide,
) {
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const tension = Math.max(36, Math.min(130, dist * 0.42));

  const offset = (pt: { x: number; y: number }, side: PortSide) => {
    if (side === "top") return { x: pt.x, y: pt.y - tension };
    if (side === "bottom") return { x: pt.x, y: pt.y + tension };
    if (side === "left") return { x: pt.x - tension, y: pt.y };
    return { x: pt.x + tension, y: pt.y };
  };

  return { cp1: offset(p0, fromPort), cp2: offset(p1, toPort) };
}

function evalCubic(p0: number, c1: number, c2: number, p1: number, t: number) {
  const omt = 1 - t;
  return (
    omt * omt * omt * p0 +
    3 * omt * omt * t * c1 +
    3 * omt * t * t * c2 +
    t * t * t * p1
  );
}

export function AmbientBackground({ mood, reducedMotion }: AmbientBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bubbleRefs = useRef<Array<HTMLDivElement | null>>([]);
  const highlightRefs = useRef<Array<HTMLDivElement | null>>([]);
  const moodRef = useRef<BackgroundMood>(mood);
  const reducedRef = useRef<boolean>(reducedMotion);
  const restartLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    restartLoopRef.current?.();
  }, [reducedMotion]);

  // Soft background-only cursor light on fine desktop pointers
  useEffect(() => {
    if (typeof window === "undefined" || reducedMotion) return;
    const isFine = window.matchMedia("(pointer: fine) and (hover: hover)").matches;
    if (!isFine) return;

    const spot = spotRef.current;
    if (!spot) return;

    let tx = window.innerWidth * 0.5;
    let ty = window.innerHeight * 0.35;
    let cx = tx;
    let cy = ty;
    let active = false;
    let rafId = 0;

    const tick = () => {
      rafId = 0;
      cx += (tx - cx) * 0.16;
      cy += (ty - cy) * 0.16;
      spot.style.transform = `translate3d(${cx - 210}px, ${cy - 210}px, 0)`;
      if (Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX;
      ty = e.clientY;
      if (!active) {
        active = true;
        spot.style.opacity = "1";
      }
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const onLeave = () => {
      active = false;
      spot.style.opacity = "0";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [reducedMotion]);

  // Single coordinated RAF loop: Connected Architecture DAG + Continuous Bubbling Code Elements
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = container.clientWidth || window.innerWidth || 1280;
    let h = container.clientHeight || window.innerHeight || 720;

    const syncSize = () => {
      w = Math.max(1, container.clientWidth || window.innerWidth);
      h = Math.max(1, container.clientHeight || window.innerHeight);
      canvas.width = w;
      canvas.height = h;
    };
    syncSize();

    let maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    let scrollTarget = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    let scrollCurrent = scrollTarget;
    let pointerTargetX = 0;
    let pointerTargetY = 0;
    let pointerCurrentX = 0;
    let pointerCurrentY = 0;

    const projectBg3D = (
      vx: number,
      vy: number,
      vz: number,
      rx: number,
      ry: number,
      cx: number,
      cy: number,
      fov = 760,
    ) => {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = vx * cosY + vz * sinY;
      const z1 = -vx * sinY + vz * cosY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = vy * cosX - z1 * sinX;
      const z2 = vy * sinX + z1 * cosX;

      const scale = fov / Math.max(200, fov + z2);
      return { x: cx + x1 * scale, y: cy + y2 * scale, scale, z: z2 };
    };

    const liveNodes = new Map<string, LiveArchNode>();
    const activePorts = new Map<string, Set<PortSide>>();
    const nodeGlow = new Map<string, number>();

    let rafId = 0;
    let isHidden = document.hidden;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const isReduced = reducedRef.current;
      const elapsed = isReduced ? 0 : Math.max(0, (now - startTime) / 1000);
      const isMobile = w < 768;
      const activeMood = moodRef.current;

      scrollCurrent += (scrollTarget - scrollCurrent) * (isReduced ? 1 : 0.14);
      pointerCurrentX += (pointerTargetX - pointerCurrentX) * (isReduced ? 1 : 0.075);
      pointerCurrentY += (pointerTargetY - pointerCurrentY) * (isReduced ? 1 : 0.075);
      const px = isReduced || isMobile ? 0 : pointerCurrentX;
      const py = isReduced || isMobile ? 0 : pointerCurrentY;
      const scrollShiftY = scrollCurrent * h * 1.15;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // ------------------------------------------------------------------
      // 0A. STARTING BACKGROUND REVEAL (Bloom Burst + Initialization Scan)
      // ------------------------------------------------------------------
      const introProgress = isReduced ? 1 : Math.min(1, elapsed / 1.35);
      const introEase = 1 - Math.pow(1 - introProgress, 3);

      if (!isReduced && introProgress < 1) {
        const bloomAlpha = (1 - introProgress) * 0.24;
        const bloomR = Math.max(1, 140 + introEase * Math.max(w, h) * 0.52);
        const cxBloom = w * 0.36;
        const cyBloom = h * 0.28;
        ctx.save();
        const grad = ctx.createRadialGradient(cxBloom, cyBloom, 0, cxBloom, cyBloom, bloomR);
        grad.addColorStop(0, `rgba(56, 189, 248, ${bloomAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(99, 102, 241, ${(bloomAlpha * 0.45).toFixed(3)})`);
        grad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cxBloom, cyBloom, bloomR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - introProgress) * 0.28).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cxBloom, cyBloom, bloomR * 0.72, 0, Math.PI * 2);
        ctx.stroke();

        // Sweeping initialization scan beam down the viewport
        const scanY = introEase * (h + 60) - 30;
        ctx.fillStyle = `rgba(56, 189, 248, ${((1 - introProgress) * 0.14).toFixed(3)})`;
        ctx.fillRect(0, scanY - 12, w, 24);
        ctx.fillStyle = `rgba(186, 230, 253, ${((1 - introProgress) * 0.42).toFixed(3)})`;
        ctx.fillRect(0, scanY, w, 1.5);
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // 0. MULTI-PLANE SPATIAL DEPTH FIELDS & 3D ORBITAL WIREFRAME GEOMETRY
      // ------------------------------------------------------------------
      ctx.save();
      const field1X = w * (0.24 + (isReduced ? 0 : Math.sin(elapsed * 0.14) * 0.06)) + px * 16;
      const field1Y = h * 0.22 - Math.min(h * 0.18, scrollCurrent * h * 0.16) + py * 12;
      const field1R = Math.max(240, Math.max(w, h) * 0.5);
      const field1 = ctx.createRadialGradient(field1X, field1Y, 0, field1X, field1Y, field1R);
      field1.addColorStop(0, "rgba(14, 38, 76, 0.48)");
      field1.addColorStop(0.45, "rgba(56, 189, 248, 0.065)");
      field1.addColorStop(1, "rgba(2, 5, 13, 0)");
      ctx.fillStyle = field1;
      ctx.fillRect(0, 0, w, h);

      const field2X = w * (0.78 + (isReduced ? 0 : Math.cos(elapsed * 0.12) * 0.05)) - px * 14;
      const field2Y = h * 0.62 - scrollCurrent * h * 0.22 - py * 10;
      const field2R = Math.max(240, Math.max(w, h) * 0.46);
      const field2 = ctx.createRadialGradient(field2X, field2Y, 0, field2X, field2Y, field2R);
      field2.addColorStop(0, "rgba(33, 28, 84, 0.4)");
      field2.addColorStop(0.5, "rgba(129, 140, 248, 0.055)");
      field2.addColorStop(1, "rgba(2, 5, 13, 0)");
      ctx.fillStyle = field2;
      ctx.fillRect(0, 0, w, h);

      // Plane 1: Tilted 3D Geodesic Orbital Polyhedron & Horizon Arc (mid-depth parallax)
      const geoCx = w * (isMobile ? 0.76 : 0.78) + px * 24;
      const geoCy = h * 0.38 - scrollCurrent * h * 0.14 + py * 16;
      const geoRadius = Math.min(260, Math.max(125, w * 0.18));
      const geoRy = isReduced ? 0.45 : elapsed * 0.11 + px * 0.12;
      const geoRx = isReduced ? 0.36 : 0.38 + Math.sin(elapsed * 0.18) * 0.06 - py * 0.1;

      const ringPtsFront: Array<{ x: number; y: number }> = [];
      const ringPtsInner: Array<{ x: number; y: number }> = [];
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 - Math.PI / 6;
        ringPtsFront.push(
          projectBg3D(
            Math.cos(ang) * geoRadius,
            Math.sin(ang) * geoRadius,
            24,
            geoRx,
            geoRy,
            geoCx,
            geoCy,
          ),
        );
        ringPtsInner.push(
          projectBg3D(
            Math.cos(ang) * (geoRadius * 0.62),
            Math.sin(ang) * (geoRadius * 0.62),
            -28,
            geoRx,
            geoRy,
            geoCx,
            geoCy,
          ),
        );
      }

      ctx.strokeStyle = "rgba(56, 189, 248, 0.085)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const p = ringPtsFront[k];
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = "rgba(129, 140, 248, 0.075)";
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const p = ringPtsInner[k];
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.stroke();

      // Depth struts connecting front hex ring to rear inner ring
      ctx.strokeStyle = "rgba(148, 163, 184, 0.055)";
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.moveTo(ringPtsFront[k].x, ringPtsFront[k].y);
        ctx.lineTo(ringPtsInner[k].x, ringPtsInner[k].y);
        ctx.stroke();

        ctx.fillStyle = k % 2 === 0 ? "rgba(125, 211, 252, 0.22)" : "rgba(165, 180, 252, 0.2)";
        ctx.beginPath();
        ctx.arc(ringPtsFront[k].x, ringPtsFront[k].y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inclined orbital trace sweeping through depth plane
      ctx.strokeStyle = "rgba(125, 211, 252, 0.065)";
      ctx.beginPath();
      for (let s = 0; s <= 48; s++) {
        const tAng = (s / 48) * Math.PI * 2;
        const orbPt = projectBg3D(
          Math.cos(tAng) * (geoRadius * 1.48),
          Math.sin(tAng) * (geoRadius * 0.42),
          Math.sin(tAng) * (geoRadius * 0.55),
          geoRx - 0.28,
          geoRy * 1.15,
          geoCx,
          geoCy,
        );
        if (s === 0) ctx.moveTo(orbPt.x, orbPt.y);
        else ctx.lineTo(orbPt.x, orbPt.y);
      }
      ctx.stroke();

      // Quiet multi-depth starfield (far subtle vs near slightly brighter)
      const starParallaxY = scrollCurrent * h * 0.18;
      for (let i = 0; i < BG_SPACE_STARS.length; i++) {
        const st = BG_SPACE_STARS[i];
        if (isMobile && !st.mobile) continue;
        const depthFactor = st.bright ? 1.5 : 0.55;
        const sx =
          (((st.xPct * w + (isReduced ? 0 : elapsed * (0.65 * depthFactor)) + px * 14 * depthFactor) % w) +
            w) %
          w;
        const sy =
          (((st.yPct * h - starParallaxY * depthFactor + py * 10 * depthFactor) % h) + h) % h;
        const topFade = Math.min(1, Math.max(0, (sy - 40) / 90));
        const twinkle = isReduced ? 1 : 0.65 + 0.35 * Math.sin(elapsed * st.twinkleFreq + st.phase);
        const alpha = st.baseAlpha * twinkle * topFade;
        if (alpha <= 0.01) continue;
        ctx.fillStyle = `rgba(${st.rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, st.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ------------------------------------------------------------------
      // 1. CONNECTED CODE ARCHITECTURE DAG (Behind Floating Bubbles)
      // ------------------------------------------------------------------
      liveNodes.clear();
      activePorts.clear();
      nodeGlow.clear();

      for (let i = 0; i < ARCH_NODES.length; i++) {
        const spec = ARCH_NODES[i];
        if (isMobile && !spec.mobile) continue;

        const phase = i * 1.3;
        const driftX = isReduced ? 0 : Math.sin(elapsed * 0.45 + phase) * 10;
        const driftY = isReduced ? 0 : Math.cos(elapsed * 0.5 + phase) * 10;
        const baseX = isMobile ? (i % 2 === 0 ? 0.25 : 0.75) * w : spec.xPct * w;
        const cx = baseX + driftX + px * 28;
        const cy = spec.yVh * h - scrollShiftY + driftY + py * 20;
        const hw = spec.w * 0.5;
        const hh = spec.h * 0.5;

        liveNodes.set(spec.id, {
          cx,
          cy,
          ports: {
            top: { x: cx, y: cy - hh },
            bottom: { x: cx, y: cy + hh },
            left: { x: cx - hw, y: cy },
            right: { x: cx + hw, y: cy },
          },
          isFocused: spec.mood === activeMood,
          isViolet: spec.mood === "understanding",
        });
        nodeGlow.set(spec.id, 0);
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let i = 0; i < ARCH_EDGES.length; i++) {
        const edge = ARCH_EDGES[i];
        const a = liveNodes.get(edge.from);
        const b = liveNodes.get(edge.to);
        if (!a || !b) continue;

        const p0 = a.ports[edge.fromPort];
        const p1 = b.ports[edge.toPort];
        if (Math.max(p0.y, p1.y) < -180 || Math.min(p0.y, p1.y) > h + 180) continue;

        if (!activePorts.has(edge.from)) activePorts.set(edge.from, new Set());
        if (!activePorts.has(edge.to)) activePorts.set(edge.to, new Set());
        activePorts.get(edge.from)!.add(edge.fromPort);
        activePorts.get(edge.to)!.add(edge.toPort);

        const { cp1, cp2 } = getBezierControlPoints(p0, edge.fromPort, p1, edge.toPort);
        const isFocused = edge.mood === activeMood;
        const isViolet = edge.mood === "understanding";

        ctx.strokeStyle = isViolet
          ? `rgba(129, 140, 248, ${isFocused ? 0.45 : 0.18})`
          : `rgba(56, 189, 248, ${isFocused ? 0.45 : 0.18})`;
        ctx.lineWidth = isFocused ? 1.6 : 1.05;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, p1.x, p1.y);
        ctx.stroke();

        // Occasional light pulse travelling along selected paths
        if (!isReduced && edge.pulse) {
          const t = (elapsed * 0.52 + i * 0.21) % 1;
          const px = evalCubic(p0.x, cp1.x, cp2.x, p1.x, t);
          const py = evalCubic(p0.y, cp1.y, cp2.y, p1.y, t);

          ctx.fillStyle = isViolet
            ? `rgba(129, 140, 248, ${isFocused ? 0.28 : 0.14})`
            : `rgba(56, 189, 248, ${isFocused ? 0.28 : 0.14})`;
          ctx.beginPath();
          ctx.arc(px, py, isFocused ? 8.5 : 6.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isViolet
            ? `rgba(224, 231, 255, ${isFocused ? 0.92 : 0.6})`
            : `rgba(224, 242, 254, ${isFocused ? 0.92 : 0.6})`;
          ctx.beginPath();
          ctx.arc(px, py, isFocused ? 3.2 : 2.4, 0, Math.PI * 2);
          ctx.fill();

          if (t > 0.85 && nodeGlow.has(edge.to)) {
            nodeGlow.set(edge.to, Math.max(nodeGlow.get(edge.to) ?? 0, (t - 0.85) / 0.15));
          }
        }
      }

      // Draw architecture node pills + attached port sockets
      ctx.textBaseline = "middle";
      for (const spec of ARCH_NODES) {
        if (isMobile && !spec.mobile) continue;
        const node = liveNodes.get(spec.id);
        if (!node || node.cy < -100 || node.cy > h + 100) continue;

        const arrival = nodeGlow.get(spec.id) ?? 0;
        const hw = spec.w * 0.5;
        const hh = spec.h * 0.5;

        ctx.save();
        ctx.globalAlpha = Math.min(0.85, (node.isFocused ? 0.65 : 0.34) + arrival * 0.2);

        ctx.fillStyle = "#09101e";
        ctx.strokeStyle = node.isViolet
          ? `rgba(129, 140, 248, ${0.42 + arrival * 0.4})`
          : `rgba(56, 189, 248, ${0.42 + arrival * 0.4})`;
        ctx.lineWidth = node.isFocused ? 1.3 : 1;
        ctx.beginPath();
        ctx.roundRect(node.cx - hw, node.cy - hh, spec.w, spec.h, 8);
        ctx.fill();
        ctx.stroke();

        if (!isReduced && arrival > 0.05) {
          ctx.strokeStyle = node.isViolet
            ? `rgba(165, 180, 252, ${(1 - arrival) * 0.55})`
            : `rgba(125, 211, 252, ${(1 - arrival) * 0.55})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(
            node.cx - hw - arrival * 10,
            node.cy - hh - arrival * 8,
            spec.w + arrival * 20,
            spec.h + arrival * 16,
            10,
          );
          ctx.stroke();
        }

        ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#e2e8f0";
        ctx.textAlign = "left";
        ctx.fillText(spec.label, node.cx - hw + 10, node.cy - 5);

        ctx.font = "500 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = node.isViolet ? "#a5b4fc" : "#7dd3fc";
        ctx.fillText(spec.sublabel, node.cx - hw + 10, node.cy + 8);

        const ports = activePorts.get(spec.id);
        if (ports) {
          ctx.fillStyle = node.isViolet ? "#a5b4fc" : "#38bdf8";
          for (const side of ports) {
            const pt = node.ports[side];
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // ------------------------------------------------------------------
      // 2. CONTINUOUS FLOATING / BUBBLING CODE ELEMENTS ("CODE IN MOTION")
      // ------------------------------------------------------------------
      const travelSpan = h + 340;
      const bottomEdge = h + 170;

      for (let i = 0; i < BUBBLES.length; i++) {
        const spec = BUBBLES[i];
        const el = bubbleRefs.current[i];
        if (!el) continue;

        if (isMobile && !spec.mobile) {
          el.style.display = "none";
          continue;
        }
        el.style.display = "block";

        const phase = i * 1.37;
        const scrollDrift = scrollCurrent * h * 0.25 * spec.depth;
        const rawOffset =
          spec.startProgress * travelSpan +
          (isReduced ? 0 : elapsed * spec.speed * 1.25) +
          scrollDrift;
        const wrapped = ((rawOffset % travelSpan) + travelSpan) % travelSpan;
        const y = bottomEdge - wrapped;

        const baseX = isMobile ? (i % 2 === 0 ? 0.24 : 0.76) * w : spec.xPct * w;
        const driftX = isReduced
          ? 0
          : Math.sin(elapsed * spec.driftFreq + phase) * spec.driftAmp;
        const x = baseX + driftX + px * 42 * spec.depth;
        const parallaxY = py * 28 * spec.depth;

        const rot = isReduced
          ? (i % 2 === 0 ? -0.025 : 0.025)
          : Math.sin(elapsed * spec.rotFreq + phase) * spec.rotAmp;
        const tiltX = isReduced ? 0 : Math.cos(elapsed * 0.6 + phase) * 0.14 - py * 0.06;
        const tiltY = isReduced ? 0 : Math.sin(elapsed * 0.7 + phase) * 0.22 + px * 0.07;
        const depthZ = isReduced ? 0 : Math.sin(elapsed * 0.65 + phase) * 26;

        // Smooth fade-in at bottom and generous fade-out beneath top navigation band
        const fadeIn = Math.min(1, Math.max(0, (bottomEdge - y) / 150));
        const fadeOut = Math.min(1, Math.max(0, (y - 54) / 170));
        const moodBoost = spec.mood === activeMood ? 1.15 : 0.88;
        const mobileScale = isMobile ? 0.78 : spec.scale;
        const introBubbleScale = isReduced ? 1 : 0.88 + 0.12 * introEase;
        const opacity = Math.min(
          0.92,
          spec.baseOpacity * (isMobile ? 0.68 : 1) * fadeIn * fadeOut * moodBoost * introEase,
        );

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + parallaxY).toFixed(1)}px, ${depthZ.toFixed(1)}px) translate(-50%, -50%) perspective(1100px) rotateY(${tiltY.toFixed(4)}rad) rotateX(${tiltX.toFixed(4)}rad) rotate(${rot.toFixed(4)}rad) scale(${(mobileScale * introBubbleScale).toFixed(3)})`;

        const hl = highlightRefs.current[i];
        if (hl && spec.lines) {
          const activeIdx = isReduced
            ? 1
            : Math.floor((elapsed * 1.1 + i * 0.7) % spec.lines.length);
          hl.style.transform = `translate3d(0, ${activeIdx * 18}px, 0)`;
        }
      }
    };

    const tick = (now: number) => {
      if (isHidden) {
        rafId = 0;
        return;
      }
      drawFrame(now);
      if (!reducedRef.current) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const ensureRunning = () => {
      if (reducedRef.current) {
        drawFrame(performance.now());
        return;
      }
      if (!isHidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    restartLoopRef.current = ensureRunning;

    const onScroll = () => {
      scrollTarget = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      if (reducedRef.current && !rafId) {
        rafId = requestAnimationFrame((now) => {
          rafId = 0;
          drawFrame(now);
        });
      }
    };

    const onResize = () => {
      syncSize();
      maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      onScroll();
    };

    const onVisibility = () => {
      isHidden = document.hidden;
      if (!isHidden) {
        ensureRunning();
      }
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        onScroll();
      });
      ro.observe(document.documentElement);
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || reducedRef.current) return;
      pointerTargetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerTargetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onPointerLeave = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };

    drawFrame(startTime);
    if (!reducedRef.current) {
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      restartLoopRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#02050d]"
    >
      {/* Section-specific atmospheric lighting */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{ background: MOOD_GRADIENTS[mood] }}
      />

      {/* Seamless top charcoal-navy atmospheric depth field (replaces grid strip) */}
      <div
        className="absolute inset-x-0 top-0 h-[440px]"
        style={{
          background:
            "linear-gradient(180deg, rgba(2,5,13,0.92) 0%, rgba(7,14,31,0.52) 48%, transparent 100%)",
        }}
      />

      {/* Stable Connected Code Architecture Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Continuous Floating / Bubbling Code Elements */}
      <div className="absolute inset-0 overflow-hidden">
        {BUBBLES.map((bubble, idx) => {
          const isViolet = bubble.mood === "understanding";

          if (bubble.kind === "label") {
            return (
              <div
                key={bubble.id}
                ref={(el) => {
                  bubbleRefs.current[idx] = el;
                }}
                data-bg-bubble={bubble.id}
                style={{ contain: "layout style paint" }}
                className={`absolute left-0 top-0 inline-flex items-center gap-2 rounded-full border bg-[#091122]/90 px-3 py-1.5 will-change-transform ${
                  isViolet ? "border-indigo-400/45" : "border-sky-400/45"
                } ${
                  bubble.glow
                    ? isViolet
                      ? "shadow-[0_0_24px_rgba(129,140,248,0.28)]"
                      : "shadow-[0_0_24px_rgba(56,189,248,0.28)]"
                    : "shadow-[0_10px_24px_rgba(2,6,23,0.5)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isViolet ? "bg-indigo-400" : "bg-sky-400"
                  }`}
                />
                <span className="font-mono text-[10px] font-semibold text-slate-100">
                  {bubble.title}
                </span>
                {bubble.tag && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold ${
                      isViolet
                        ? "bg-indigo-400/20 text-indigo-300"
                        : "bg-sky-400/20 text-sky-300"
                    }`}
                  >
                    {bubble.tag}
                  </span>
                )}
              </div>
            );
          }

          if (bubble.kind === "snippet") {
            return (
              <div
                key={bubble.id}
                ref={(el) => {
                  bubbleRefs.current[idx] = el;
                }}
                data-bg-bubble={bubble.id}
                style={{ width: "248px", contain: "layout style paint" }}
                className={`absolute left-0 top-0 overflow-hidden rounded-xl border bg-[#080f1d]/90 p-2.5 will-change-transform ${
                  isViolet ? "border-indigo-400/40" : "border-sky-400/40"
                } ${
                  bubble.glow
                    ? isViolet
                      ? "shadow-[0_0_28px_rgba(129,140,248,0.22)]"
                      : "shadow-[0_0_28px_rgba(56,189,248,0.22)]"
                    : "shadow-[0_12px_28px_rgba(2,6,23,0.55)]"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[9.5px] font-semibold text-slate-200">
                    {bubble.title}
                  </span>
                  {bubble.tag && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-semibold ${
                        isViolet
                          ? "bg-indigo-400/20 text-indigo-300"
                          : "bg-sky-400/20 text-sky-300"
                      }`}
                    >
                      {bubble.tag}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 font-mono text-[9px] leading-[15px]">
                  {bubble.lines?.map((line, lIdx) => (
                    <div key={lIdx} className={`truncate ${LINE_CLASSES[line.tone]}`}>
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div
              key={bubble.id}
              ref={(el) => {
                bubbleRefs.current[idx] = el;
              }}
              data-bg-bubble={bubble.id}
              style={{ width: "276px", contain: "layout style paint" }}
              className={`absolute left-0 top-0 overflow-hidden rounded-xl border bg-[#090f1d]/92 will-change-transform ${
                isViolet ? "border-indigo-400/45" : "border-sky-400/45"
              } ${
                bubble.glow
                  ? isViolet
                    ? "shadow-[0_0_32px_rgba(129,140,248,0.22)]"
                    : "shadow-[0_0_32px_rgba(56,189,248,0.22)]"
                  : "shadow-[0_16px_36px_rgba(2,6,23,0.62)]"
              }`}
            >
              <div className="flex h-[28px] items-center gap-2 border-b border-white/8 bg-[#10192d] px-2.5">
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400/40" />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400/40" />
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400/40" />
                </div>
                {bubble.tag && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold ${
                      isViolet
                        ? "bg-indigo-400/20 text-indigo-300"
                        : "bg-sky-400/20 text-sky-300"
                    }`}
                  >
                    {bubble.tag}
                  </span>
                )}
                <span className="truncate font-mono text-[10px] font-semibold text-slate-100">
                  {bubble.title}
                </span>
              </div>
              <div className="relative flex px-2 py-2">
                <div className="mr-2 flex w-4 shrink-0 flex-col text-right font-mono text-[8.5px] leading-[18px] text-slate-500">
                  {bubble.lines?.map((_, lIdx) => (
                    <span key={lIdx}>0{lIdx + 1}</span>
                  ))}
                </div>
                <div className="relative min-w-0 flex-1 font-mono text-[9px] leading-[18px]">
                  <div
                    ref={(el) => {
                      highlightRefs.current[idx] = el;
                    }}
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[18px] border-l-2 transition-transform duration-300 will-change-transform ${
                      isViolet
                        ? "border-indigo-400 bg-indigo-400/14"
                        : "border-sky-400 bg-sky-400/14"
                    }`}
                  />
                  {bubble.lines?.map((line, lIdx) => (
                    <div key={lIdx} className={`relative truncate pl-1.5 ${LINE_CLASSES[line.tone]}`}>
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle center contrast scrim so foreground typography stays crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 52% 62% at 50% 45%, rgba(5, 8, 16, 0.42), transparent 80%)",
        }}
      />

      {/* Soft cursor-following background illumination */}
      <div
        ref={spotRef}
        className="absolute left-0 top-0 h-[420px] w-[420px] rounded-full opacity-0 transition-opacity duration-500 will-change-transform"
        style={{
          background:
            "radial-gradient(circle, rgba(56, 189, 248, 0.11) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%)",
        }}
      />

      {/* Very light grain texture */}
      <div
        className="absolute inset-0 opacity-[0.025]"
        style={{ backgroundImage: GRAIN_SVG }}
      />
    </div>
  );
}
