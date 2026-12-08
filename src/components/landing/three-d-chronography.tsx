"use client";

import { useEffect, useRef, useState } from "react";

type ChronographyStage = {
  id: string;
  timecode: string;
  commit: string;
  title: string;
  module: string;
  summary: string;
  metricLabel: string;
  metricValue: string;
  accentVar: string;
  tilt: { x: number; y: number };
  snippet: string[];
  activeNodes: string[];
};

const STAGES: ChronographyStage[] = [
  {
    id: "ingest",
    timecode: "T+000ms",
    commit: "sha: 8f31c0a",
    title: "GitHub Archive Stream",
    module: "src/lib/pipeline/archive.ts",
    summary:
      "Fetches the default branch tarball at a recorded commit SHA and extracts safely with size limits—no git clone, no stored GitHub token.",
    metricLabel: "SNAPSHOT",
    metricValue: "Commit-pinned",
    accentVar: "var(--accent)",
    tilt: { x: 8, y: -11 },
    snippet: [
      "const archive = await fetchCommitArchive(repoUrl, commitSha);",
      "await extractTarball(archive, { maxBytes, targetDir });",
      "return { commitSha, extractedAt: Date.now() };",
    ],
    activeNodes: ["github", "parser"],
  },
  {
    id: "parse",
    timecode: "T+240ms",
    commit: "sha: 8f31c0a",
    title: "ts-morph AST Resolution",
    module: "src/lib/parser/resolve.ts",
    summary:
      "Uses the repository's own tsconfig.json and TypeScript resolver so path aliases, index barrels, and require() calls resolve truthfully.",
    metricLabel: "EDGE RULE",
    metricValue: "100% AST-verified",
    accentVar: "var(--kind-typescript)",
    tilt: { x: 11, y: -4 },
    snippet: [
      "const imports = scanModuleImports(sourceFile);",
      "const target = resolveWithTsConfig(specifier, tsconfig);",
      "if (!target) reportUnresolved(specifier); // never guessed",
    ],
    activeNodes: ["parser", "adapters"],
  },
  {
    id: "adapt",
    timecode: "T+510ms",
    commit: "sha: 8f31c0a",
    title: "Framework Adapter Chain",
    module: "src/lib/parser/adapters/index.ts",
    summary:
      "Detects Next.js, Express, NestJS, React, or fallback conventions in fixed order—tagging pages, API routes, services, and hooks.",
    metricLabel: "ADAPTERS",
    metricValue: "5 frameworks",
    accentVar: "var(--kind-tsx)",
    tilt: { x: 6, y: 6 },
    snippet: [
      "const adapters = [nextAdapter, expressAdapter, nestAdapter, reactAdapter];",
      "const match = adapters.find((a) => a.detect(files)) ?? fallbackAdapter;",
      "return match.classify(files, exactSyntaxRoutes);",
    ],
    activeNodes: ["adapters", "graph"],
  },
  {
    id: "layout",
    timecode: "T+790ms",
    commit: "sha: 8f31c0a",
    title: "Fold, Layout & Blast Radius",
    module: "src/lib/graph/fold.ts",
    summary:
      "Folds directories bottom-up into ~24 readable modules, runs dagre layout weighted by fan-in, and computes transitive blast radius & cycles.",
    metricLabel: "GRAPH MATH",
    metricValue: "Pure browser walk",
    accentVar: "var(--incoming)",
    tilt: { x: -4, y: 10 },
    snippet: [
      "const folded = foldDirectories(files, edges, { targetModules: 24 });",
      "const cycles = findImportLoops(edges);",
      "const radius = walkTransitive(selectedId, edges, 'incoming');",
    ],
    activeNodes: ["graph", "explain"],
  },
  {
    id: "explain",
    timecode: "T+1080ms",
    commit: "sha: a49e72d",
    title: "Cached AI & Staleness Chronography",
    module: "src/lib/ai/explain.ts",
    summary:
      "Builds prompts from real one-hop neighbours at the parsed commit, caches by content hash + model, and flags stale nodes when HEAD advances.",
    metricLabel: "CACHE KEY",
    metricValue: "hash + prompt + sha",
    accentVar: "var(--outgoing)",
    tilt: { x: -7, y: -6 },
    snippet: [
      "const key = hashExplainTarget(contentHash, PROMPT_VER, MODEL);",
      "const cached = await lookupExplanation(key);",
      "const isStale = headCommitSha !== analysis.commitSha;",
    ],
    activeNodes: ["explain", "github"],
  },
];

const SPATIAL_NODES = [
  { id: "github", label: "GitHub Tarball", sub: "commit-pinned", x: 12, y: 18, z: 22, color: "var(--accent)" },
  { id: "parser", label: "ts-morph AST", sub: "imports & require", x: 56, y: 14, z: 42, color: "var(--kind-typescript)" },
  { id: "adapters", label: "Framework Adapters", sub: "routes & roles", x: 74, y: 52, z: 34, color: "var(--kind-tsx)" },
  { id: "graph", label: "Dagre + Walk", sub: "blast radius", x: 38, y: 74, z: 54, color: "var(--incoming)" },
  { id: "explain", label: "OpenRouter Cache", sub: "staleness check", x: 10, y: 56, z: 30, color: "var(--outgoing)" },
] as const;

export function ThreeDChronography() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [pointerTilt, setPointerTilt] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STAGES.length);
    }, 3800);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  const active = STAGES[activeIndex];

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerTilt({ x: -ny * 10, y: nx * 12 });
  }

  function handlePointerLeave() {
    setPointerTilt({ x: 0, y: 0 });
  }

  const rotateX = active.tilt.x + pointerTilt.x;
  const rotateY = active.tilt.y + pointerTilt.y;

  return (
    <section
      id="chronography"
      className="relative overflow-hidden border-y border-border bg-surface-muted/40 py-20 sm:py-28"
    >
      <div className="tech-dot-bg pointer-events-none absolute inset-0 opacity-50" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Section header */}
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 font-mono text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              3D CHRONOGRAPHY · TEMPORAL PIPELINE
            </div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Watch code turn into truth across commit time.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Scrub through the five deterministic stages—from pinned GitHub archive to
              cached AI explanation. Move your cursor over the 3D stage to inspect depth
              planes in real time.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className="rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-accent/50"
            >
              {autoPlay ? "Pause Orbit" : "Auto Orbit"}
            </button>
            <span className="rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-xs text-muted-foreground">
              {active.timecode}
            </span>
          </div>
        </div>

        {/* Main 3D Stage + Timeline Scrubber */}
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.95fr] lg:items-center">
          {/* 3D Perspective Stage */}
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className="perspective-stage relative min-h-[420px] select-none rounded-2xl border border-border bg-surface/70 p-4 shadow-xl backdrop-blur-md sm:min-h-[460px] sm:p-6"
          >
            {/* Top telemetry bar */}
            <div className="relative z-10 flex items-center justify-between border-b border-border/70 pb-3 font-mono text-[11px] text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-incoming" />
                <span>{active.commit}</span>
              </div>
              <span>
                3D TILT ({rotateX.toFixed(0)}°, {rotateY.toFixed(0)}°)
              </span>
            </div>

            {/* 3D Transformed Plane */}
            <div
              className="preserve-3d relative mt-4 h-[340px] w-full transition-transform duration-700 ease-out"
              style={{
                transform: `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
              }}
            >
              {/* Back plane: spatial coordinate grid */}
              <div
                className="tech-grid-bg absolute inset-2 rounded-xl border border-border/70 bg-surface-muted/60 shadow-inner"
                style={{ transform: "translateZ(-18px)" }}
              />

              {/* Mid plane: SVG dependency edges */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                style={{ transform: "translateZ(10px)" }}
              >
                <path
                  d="M 22 24 L 62 20 L 80 56 L 46 78 L 20 60 Z"
                  fill="none"
                  stroke="var(--edge)"
                  strokeWidth="0.6"
                  strokeOpacity="0.6"
                />
                <path
                  d="M 22 24 L 62 20 L 80 56 L 46 78 L 20 60 Z"
                  fill="none"
                  stroke={active.accentVar}
                  strokeWidth="0.85"
                  className="animate-flow-dash"
                />
              </svg>

              {/* Foreground 3D Floating Nodes */}
              {SPATIAL_NODES.map((node) => {
                const isActive = active.activeNodes.includes(node.id);
                return (
                  <div
                    key={node.id}
                    className={`absolute w-36 rounded-xl border px-3 py-2 backdrop-blur-md transition-all duration-500 sm:w-40 ${
                      isActive
                        ? "border-accent/80 bg-surface shadow-lg ring-2 ring-accent/20"
                        : "border-border/80 bg-surface/85 opacity-75"
                    }`}
                    style={{
                      left: `${node.x}%`,
                      top: `${node.y}%`,
                      transform: `translateZ(${isActive ? node.z + 24 : node.z}px) scale(${
                        isActive ? 1.06 : 0.96
                      })`,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: node.color }}
                      />
                      <span className="truncate font-mono text-[11px] font-semibold">
                        {node.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                      {node.sub}
                    </p>
                  </div>
                );
              })}

              {/* Floating Code Artifact Card in Z-space */}
              <div
                className="absolute bottom-3 right-3 hidden w-72 rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur-md sm:block"
                style={{ transform: "translateZ(68px)" }}
              >
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                  <span className="truncate">{active.module}</span>
                  <span style={{ color: active.accentVar }}>{active.metricValue}</span>
                </div>
                <pre className="overflow-hidden font-mono text-[10px] leading-relaxed text-foreground/90">
                  {active.snippet.join("\n")}
                </pre>
              </div>
            </div>
          </div>

          {/* Chronography Timeline Scrubber */}
          <div className="space-y-3">
            {STAGES.map((stage, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setActiveIndex(idx);
                  }}
                  className={`group relative w-full rounded-xl border p-4 text-left transition-all duration-300 ${
                    selected
                      ? "border-accent/60 bg-surface shadow-md"
                      : "border-border/70 bg-surface/50 hover:border-border hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-md font-mono text-[11px] font-semibold"
                        style={{
                          backgroundColor: selected
                            ? `color-mix(in oklab, ${stage.accentVar} 18%, transparent)`
                            : "var(--surface-muted)",
                          color: selected ? stage.accentVar : "var(--muted-foreground)",
                        }}
                      >
                        0{idx + 1}
                      </span>
                      <span className="text-sm font-semibold tracking-tight">
                        {stage.title}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {stage.timecode}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {stage.summary}
                  </p>

                  {selected && (
                    <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 font-mono text-[10px]">
                      <span className="text-muted-foreground">{stage.module}</span>
                      <span style={{ color: stage.accentVar }}>
                        {stage.metricLabel}: {stage.metricValue}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
