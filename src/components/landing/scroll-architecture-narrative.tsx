"use client";

import { useEffect, useRef, useState } from "react";

import { ScrollReveal } from "@/components/landing/scroll-reveal";
import {
  CALL_FLOW_STEPS,
  DEPENDENCY_EDGES,
  REPO_FILES,
  STORY_STAGES,
} from "@/components/landing/workspace-data";

type ScrollArchitectureNarrativeProps = {
  reducedMotion: boolean;
};

export function ScrollArchitectureNarrative({
  reducedMotion,
}: ScrollArchitectureNarrativeProps) {
  const [activeStage, setActiveStage] = useState(0);
  const [inspectedFileId, setInspectedFileId] = useState("apiOrders");

  const sectionRef = useRef<HTMLElement>(null);
  const panelGlowRef = useRef<HTMLDivElement>(null);
  const stageRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const nodes = stageRefs.current.filter((n): n is HTMLDivElement => n !== null);
    if (nodes.length === 0 || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stageIdx ?? 0);
            setActiveStage(idx);
          }
        }
      },
      { rootMargin: "-26% 0px -32% 0px", threshold: 0.08 },
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Scroll-responsive subtle parallax inside the sticky visual stage
  useEffect(() => {
    if (typeof window === "undefined" || reducedMotion) return;
    let rafId = 0;

    const updateParallax = () => {
      rafId = 0;
      const section = sectionRef.current;
      const glow = panelGlowRef.current;
      if (!section || !glow) return;
      const rect = section.getBoundingClientRect();
      const total = Math.max(1, rect.height - window.innerHeight);
      const progress = Math.max(0, Math.min(1, -rect.top / total));
      const shiftY = (progress - 0.5) * 64;
      glow.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateParallax);
    };

    updateParallax();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, [reducedMotion]);

  const currentStage = STORY_STAGES[activeStage] ?? STORY_STAGES[0];
  const expandedFile =
    REPO_FILES.find((f) => f.id === inspectedFileId) ?? REPO_FILES[2];

  const isGridStage = activeStage === 0 || activeStage === 1;
  const isUnderstandStage = activeStage === 2;
  const isLayerStage = activeStage === 3;
  const isTraceStage = activeStage === 4;

  return (
    <section
      id="workflow"
      ref={sectionRef}
      className="relative py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="max-w-3xl space-y-4">
          <ScrollReveal reducedMotion={reducedMotion}>
            <div className="font-mono text-xs font-medium tracking-[0.2em] text-sky-400 uppercase">
              Analysis Pipeline
            </div>
          </ScrollReveal>
          <ScrollReveal reducedMotion={reducedMotion} delayMs={70}>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              Follow source code from raw tree to dependency graph.
            </h2>
          </ScrollReveal>
          <ScrollReveal reducedMotion={reducedMotion} delayMs={140}>
            <p className="text-lg leading-relaxed text-slate-300 sm:text-xl">
              Scroll through all five stages—or select any step directly—to watch static
              AST bindings organize repository files into clear layers and call paths.
            </p>
          </ScrollReveal>
        </div>

        <div className="mt-16 grid gap-12 lg:grid-cols-12 lg:items-start lg:gap-14">
          {/* Left: 5 Chronological Scroll Stages */}
          <div className="min-w-0 space-y-6 lg:col-span-5 lg:space-y-20 lg:pb-16">
            {STORY_STAGES.map((stage, idx) => {
              const isActive = activeStage === idx;
              return (
                <div
                  key={stage.id}
                  data-stage-idx={idx}
                  ref={(el) => {
                    stageRefs.current[idx] = el;
                  }}
                >
                  <ScrollReveal
                    reducedMotion={reducedMotion}
                    delayMs={Math.min(idx, 2) * 50}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={`w-full rounded-2xl border p-6 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:p-8 ${
                        isActive
                          ? "lg:translate-x-1.5 border-sky-400/55 bg-[#0b1222] shadow-[0_24px_55px_-22px_rgba(56,189,248,0.45),inset_0_1px_0_rgba(125,211,252,0.2)]"
                          : "border-white/8 bg-[#090d16]/75 hover:-translate-y-0.5 hover:border-white/22"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.18em] text-sky-400 uppercase">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive
                                ? "animate-node-beacon bg-sky-400"
                                : "bg-slate-600"
                            }`}
                          />
                          {stage.num} · {stage.phase}
                        </span>
                        <span className="font-mono text-xs text-slate-400">
                          {stage.metric}
                        </span>
                      </div>

                      <h3 className="mt-4 text-2xl font-semibold tracking-tight text-white">
                        {stage.title}
                      </h3>
                      <p className="mt-3 text-base leading-relaxed text-slate-300 sm:text-lg">
                        {stage.description}
                      </p>
                    </button>
                  </ScrollReveal>
                </div>
              );
            })}
          </div>

          {/* Right: Sticky Chronological Visual Stage */}
          <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-7">
            <ScrollReveal reducedMotion={reducedMotion}>
              <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#0a0f1a]/92 p-6 shadow-[0_32px_85px_-22px_rgba(2,6,23,0.95),inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-8">
              <div
                ref={panelGlowRef}
                aria-hidden="true"
                className="pointer-events-none absolute -inset-y-12 inset-x-0 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.16),rgba(99,102,241,0.06)_45%,transparent_70%)] will-change-transform"
              />

              {/* Stage Header & Step Switcher */}
              <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
                <div>
                  <div className="font-mono text-xs tracking-wider text-sky-400 uppercase">
                    Stage {currentStage.num} · {currentStage.phase}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-white">
                    {currentStage.metric}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {STORY_STAGES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      aria-label={`Stage ${s.num}: ${s.phase}`}
                      className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                        activeStage === idx
                          ? "bg-sky-400 text-[#06080d]"
                          : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {s.num}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Visual State 1 & 2: Organized Grid + Drawn Dependency Connections */}
              {isGridStage && (
                <div key={`stage-grid-${activeStage}`} className="animate-panel-swap relative mt-6 space-y-5">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {REPO_FILES.map((file, idx) => (
                      <div
                        key={file.id}
                        style={{
                          transitionDelay: reducedMotion ? "0ms" : `${idx * 45}ms`,
                        }}
                        className={`rounded-2xl border p-4 transition-all duration-300 ${
                          activeStage === 1 && file.id === "useCart"
                            ? "border-sky-400/60 bg-sky-400/10"
                            : "border-white/12 bg-[#070b13]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-sky-400">
                            {file.folder}
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            {file.layerLabel}
                          </span>
                        </div>
                        <div className="mt-2 font-mono text-base font-semibold text-white">
                          {file.path}
                        </div>
                        <p className="mt-1.5 text-sm text-slate-400">{file.role}</p>
                      </div>
                    ))}
                  </div>

                  {/* Stage 2: Dependency edges draw in */}
                  <div className="rounded-2xl border border-white/10 bg-[#060911] p-4">
                    <div className="mb-2.5 flex items-center justify-between font-mono text-xs">
                      <span className="text-slate-400">AST Dependency Graph</span>
                      <span className="text-sky-300">
                        {activeStage === 0
                          ? "Assembling files..."
                          : "3 verified connections drawn"}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {DEPENDENCY_EDGES.map((edge) => (
                        <div
                          key={edge.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-all duration-300 ${
                            activeStage === 1
                              ? "border-sky-400/35 bg-sky-400/8 opacity-100"
                              : "border-white/6 bg-white/[0.02] opacity-40"
                          }`}
                        >
                          <span className="font-mono font-medium text-sky-300">
                            {edge.label}
                          </span>
                          <span className="truncate text-slate-400">
                            {edge.explanation}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Visual State 3: Selected File Expands into Readable Code Panel */}
              {isUnderstandStage && (
                <div key="stage-understand" className="animate-panel-swap relative mt-6 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {REPO_FILES.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setInspectedFileId(file.id)}
                        className={`rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                          expandedFile.id === file.id
                            ? "border-sky-400/70 bg-sky-400/15 text-sky-200"
                            : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        {file.path}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-sky-400/35 bg-[#060911] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <span className="font-mono text-base font-semibold text-white">
                          {expandedFile.path}
                        </span>
                        <p className="mt-1 text-sm text-slate-300">
                          {expandedFile.summary}
                        </p>
                      </div>
                      <span className="rounded-full bg-sky-400/15 px-3 py-1 font-mono text-xs text-sky-300">
                        {expandedFile.layerLabel}
                      </span>
                    </div>

                    <pre className="mt-4 overflow-x-auto rounded-xl border border-white/8 bg-[#04060b] p-4 font-mono text-[13px] leading-6 text-slate-200 sm:text-sm">
                      {expandedFile.snippet.join("\n")}
                    </pre>

                    <div className="mt-4 flex flex-wrap gap-4 font-mono text-xs text-slate-400">
                      <span>
                        Imports:{" "}
                        <strong className="text-sky-300">
                          {expandedFile.imports[0] ?? "None"}
                        </strong>
                      </span>
                      <span>
                        Imported by:{" "}
                        <strong className="text-indigo-300">
                          {expandedFile.importedBy[0] ?? "Entry point"}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Visual State 4: Graph Reorganizes into Application, API, and Database Layers */}
              {isLayerStage && (
                <div key="stage-layers" className="animate-panel-swap relative mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    {
                      title: "APPLICATION",
                      subtitle: "UI + State Hooks",
                      accent: "border-sky-400/40 bg-sky-400/8",
                      files: REPO_FILES.filter((f) => f.cluster === "application"),
                    },
                    {
                      title: "API",
                      subtitle: "Auth & Route Handler",
                      accent: "border-indigo-400/40 bg-indigo-400/8",
                      files: REPO_FILES.filter((f) => f.cluster === "api"),
                    },
                    {
                      title: "DATABASE",
                      subtitle: "Postgres + RLS",
                      accent: "border-emerald-400/40 bg-emerald-400/8",
                      files: REPO_FILES.filter((f) => f.cluster === "database"),
                    },
                  ].map((col) => (
                    <div
                      key={col.title}
                      className={`rounded-2xl border p-4 ${col.accent}`}
                    >
                      <div className="font-mono text-xs font-semibold tracking-wider text-white">
                        {col.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {col.subtitle}
                      </div>
                      <div className="mt-4 space-y-2.5">
                        {col.files.map((f) => (
                          <div
                            key={f.id}
                            className="rounded-xl border border-white/10 bg-[#060911] p-3"
                          >
                            <div className="font-mono text-xs font-semibold text-white">
                              {f.path}
                            </div>
                            <div className="mt-1 text-xs text-slate-400">
                              {f.role}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Dynamic Visual State 5: Single End-to-End Dependency Path Highlighted */}
              {isTraceStage && (
                <div key="stage-trace" className="animate-panel-swap relative mt-6 space-y-3">
                  {CALL_FLOW_STEPS.map((step, idx) => {
                    const file = REPO_FILES.find((f) => f.id === step.fileId);
                    if (!file) return null;
                    return (
                      <div key={step.step} className="space-y-2">
                        <div className="flex items-center justify-between gap-4 rounded-2xl border border-sky-400/50 bg-sky-400/10 px-4 py-3.5">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400 font-mono text-xs font-semibold text-[#06080d]">
                              0{step.step}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-mono text-sm font-semibold text-white">
                                {step.fn}
                              </div>
                              <div className="truncate text-xs text-slate-300">
                                {file.path} · {step.detail}
                              </div>
                            </div>
                          </div>
                          <span className="hidden shrink-0 rounded-md bg-white/8 px-2.5 py-1 font-mono text-xs text-sky-300 sm:inline-block">
                            {file.layerLabel}
                          </span>
                        </div>
                        {idx < CALL_FLOW_STEPS.length - 1 && (
                          <div
                            aria-hidden="true"
                            className="ml-8 h-3 w-0.5 bg-sky-400/60"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}
