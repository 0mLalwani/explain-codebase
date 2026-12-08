"use client";

import { useEffect, useRef, useState } from "react";

import {
  DEPENDENCY_EDGES,
  HERO_PHASES,
  REPO_FILES,
  type HeroPhaseSpec,
  type RepoFileSpec,
} from "@/components/landing/workspace-data";

type HeroArchitectureStageProps = {
  reducedMotion: boolean;
};

function renderSyntaxToken(tok: string, idx: number) {
  if (/^(import|export|from|function|async|const|return|if|await)$/.test(tok)) {
    return (
      <span key={idx} className="text-sky-400">
        {tok}
      </span>
    );
  }
  if (/^(useCart|App|Checkout|POST|requireOrg|orders|pgTable|db)$/.test(tok)) {
    return (
      <span key={idx} className="text-indigo-300">
        {tok}
      </span>
    );
  }
  if (tok.startsWith("'") || tok.endsWith("'")) {
    return (
      <span key={idx} className="text-emerald-400">
        {tok}
      </span>
    );
  }
  return <span key={idx}>{tok}</span>;
}

export function HeroArchitectureStage({ reducedMotion }: HeroArchitectureStageProps) {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || paused) return;
    const id = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % HERO_PHASES.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [reducedMotion, paused]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reducedMotion || e.pointerType !== "mouse" || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    cardRef.current.style.transform = `perspective(1400px) rotateY(${(nx * 3.2).toFixed(2)}deg) rotateX(${(-ny * 2.6).toFixed(2)}deg)`;
  }

  function resetCardTilt() {
    if (!cardRef.current) return;
    cardRef.current.style.transform = "perspective(1400px) rotateY(0deg) rotateX(0deg)";
  }

  const activePhase: HeroPhaseSpec = HERO_PHASES[phaseIdx] ?? HERO_PHASES[0];
  const activeFileId = selectedFileId ?? activePhase.activeFileId;
  const activeFile: RepoFileSpec =
    REPO_FILES.find((f) => f.id === activeFileId) ?? REPO_FILES[0];

  const activeEdge =
    DEPENDENCY_EDGES.find((e) => e.from === activeFile.id || e.to === activeFile.id) ??
    DEPENDENCY_EDGES[0];

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        setPaused(false);
        resetCardTilt();
      }}
      className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#080d18]/92 shadow-[0_36px_100px_-24px_rgba(2,6,23,0.95),inset_0_1px_0_rgba(255,255,255,0.09)] transition-transform duration-300 ease-out will-change-transform"
    >
      {/* Restrained horizontal scan-line */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="animate-scan-line pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-sky-400/18 via-sky-400/5 to-transparent border-t border-sky-400/40"
        />
      )}

      {/* Top Bar: Repo Identity + Progress Sequence (Import -> Analyze -> Understand -> Architecture) */}
      <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0d1320]/90 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-semibold text-white">
            explain-codebase
          </span>
          <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-0.5 font-mono text-xs font-medium text-sky-300">
            main · AST
          </span>
        </div>

        {/* Chronological Progress Sequence */}
        <div
          role="tablist"
          aria-label="Code Through Time stages"
          className="flex flex-wrap items-center gap-1.5"
        >
          {HERO_PHASES.map((phase, idx) => {
            const isCurrent = idx === phaseIdx && selectedFileId === null;
            const isPassed = idx <= phaseIdx && selectedFileId === null;
            return (
              <div key={phase.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    setSelectedFileId(null);
                    setPhaseIdx(idx);
                    setPaused(true);
                  }}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    isCurrent
                      ? "bg-sky-400 text-[#06080d]"
                      : isPassed
                        ? "bg-sky-400/15 text-sky-200 hover:bg-sky-400/25"
                        : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {phase.label}
                </button>
                {idx < HERO_PHASES.length - 1 && (
                  <span aria-hidden="true" className="text-xs text-slate-600">
                    →
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Central File Node Visualization + SVG Dependency Graph */}
      <div className="relative px-5 pt-6 pb-5 sm:px-7 sm:pt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-slate-300">{activePhase.caption}</span>
          <span className="font-mono text-xs text-sky-300">
            {activeEdge.label}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {REPO_FILES.map((file, idx) => {
            const isSelected = file.id === activeFile.id;
            const isConnected =
              activeEdge.from === file.id || activeEdge.to === file.id;

            return (
              <button
                key={file.id}
                type="button"
                data-cursor-label="Inspect"
                onClick={() => {
                  setSelectedFileId(file.id);
                  setPaused(true);
                }}
                onMouseEnter={() => setHoveredNodeId(file.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                style={{
                  animationDelay: reducedMotion ? "0ms" : `${idx * 75}ms`,
                }}
                className={`animate-word-reveal group relative flex flex-col justify-between rounded-2xl border p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  isSelected
                    ? "-translate-y-1 scale-[1.015] border-sky-400/75 bg-sky-400/12 shadow-[0_18px_36px_-18px_rgba(56,189,248,0.55),inset_0_1px_0_rgba(125,211,252,0.22)]"
                    : isConnected
                      ? "border-sky-400/35 bg-white/[0.04] hover:-translate-y-0.5 hover:border-sky-400/60"
                      : "border-white/10 bg-white/[0.02] hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.04]"
                }`}
              >
                {hoveredNodeId === file.id && (
                  <span className="pointer-events-none absolute -top-3 right-3 rounded-md border border-sky-400/40 bg-[#080d18] px-2 py-0.5 font-mono text-[10px] text-sky-300 shadow-lg">
                    {file.imports.length > 0 ? `-> ${file.imports[0]}` : "RLS table"}
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-xs font-semibold uppercase ${
                      isSelected
                        ? "bg-sky-400/20 text-sky-300"
                        : "bg-white/5 text-slate-400"
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="animate-node-beacon h-1.5 w-1.5 rounded-full bg-sky-400"
                      />
                    )}
                    {file.layerLabel}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    0{idx + 1}
                  </span>
                </div>

                <div className="mt-3">
                  <div className="font-mono text-sm font-semibold text-white sm:text-[15px]">
                    {file.path}
                  </div>
                  <div className="mt-1 text-xs text-slate-400 sm:text-sm">
                    {file.role}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean SVG Dependency Arc Strip connecting the 4 nodes horizontally on desktop */}
        <div className="mt-2 hidden lg:block" aria-hidden="true">
          <svg
            viewBox="0 0 1000 44"
            className="h-11 w-full overflow-visible"
            fill="none"
          >
            {[
              { id: "e-app-hook", d: "M 120 4 C 190 38, 310 38, 375 4", x1: 120, x2: 375 },
              { id: "e-hook-api", d: "M 375 4 C 445 38, 560 38, 625 4", x1: 375, x2: 625 },
              { id: "e-api-db", d: "M 625 4 C 695 38, 810 38, 880 4", x1: 625, x2: 880 },
            ].map((pathSpec) => {
              const isHighlighted = activeEdge.id === pathSpec.id;
              return (
                <g key={pathSpec.id}>
                  <path
                    d={pathSpec.d}
                    stroke={isHighlighted ? "#38bdf8" : "rgba(148,163,184,0.22)"}
                    strokeWidth={isHighlighted ? 2.2 : 1.3}
                    className={
                      isHighlighted && !reducedMotion ? "animate-flow-dash" : ""
                    }
                  />
                  <circle
                    cx={pathSpec.x1}
                    cy={4}
                    r={isHighlighted ? 3.2 : 2}
                    fill={isHighlighted ? "#38bdf8" : "rgba(148,163,184,0.35)"}
                  />
                  <circle
                    cx={pathSpec.x2}
                    cy={4}
                    r={isHighlighted ? 3.2 : 2}
                    fill={isHighlighted ? "#38bdf8" : "rgba(148,163,184,0.35)"}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Crisp Readable Code Panel */}
      <div
        key={activeFile.id}
        className="animate-panel-swap border-t border-white/10 bg-[#060912] p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm font-semibold text-white sm:text-base">
              {activeFile.path}
            </span>
            <span className="text-sm text-slate-400">— {activeFile.summary}</span>
          </div>
          <span className="font-mono text-xs text-sky-400 sm:text-sm">
            {activeFile.imports.length > 0
              ? `imports ${activeFile.imports[0]}`
              : `imported by ${activeFile.importedBy[0]}`}
          </span>
        </div>

        <pre className="overflow-x-auto rounded-2xl border border-white/8 bg-[#05070c] p-4 font-mono text-[13px] leading-6 text-slate-200 sm:p-5 sm:text-sm">
          {activeFile.snippet.map((line, i) => {
            const isKeyLine = i === 1 || i === 2;
            return (
              <div
                key={i}
                className={`flex gap-4 rounded px-2 transition-colors hover:bg-white/[0.04] ${
                  isKeyLine ? "border-l-2 border-sky-400/70 bg-sky-400/8" : ""
                }`}
              >
                <span className="select-none text-slate-600">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <code>
                  {line
                    .split(/(\s+|[(){}[\];,.])/)
                    .map((tok, tIdx) => renderSyntaxToken(tok, tIdx))}
                </code>
              </div>
            );
          })}
        </pre>
      </div>
    </div>
  );
}
