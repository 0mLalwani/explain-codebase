"use client";

import { useAuth, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand/logo";
import {
  AmbientBackground,
  type BackgroundMood,
} from "@/components/landing/ambient-background";
import { CustomCursor } from "@/components/landing/custom-cursor";
import { HeroArchitectureStage } from "@/components/landing/hero-architecture-stage";
import { LogoLoader } from "@/components/landing/logo-loader";
import { ScrollArchitectureNarrative } from "@/components/landing/scroll-architecture-narrative";
import { ScrollReveal } from "@/components/landing/scroll-reveal";
import { CODE_TO_EXPLAIN_EXAMPLES } from "@/components/landing/workspace-data";

const NAV_LINKS: Array<{ href: string; id: string; label: string; mood: BackgroundMood }> = [
  { href: "#overview", id: "overview", label: "Overview", mood: "repository" },
  { href: "#workflow", id: "workflow", label: "Pipeline", mood: "analysis" },
  { href: "#architecture", id: "architecture", label: "Inspector", mood: "understanding" },
  { href: "#start", id: "start", label: "Access", mood: "architecture" },
];

export function LandingPage() {
  const { isSignedIn } = useAuth();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeExampleId, setActiveExampleId] = useState<string>(
    CODE_TO_EXPLAIN_EXAMPLES[0].id,
  );
  const [activeSectionId, setActiveSectionId] = useState<string>("overview");
  const [bgMood, setBgMood] = useState<BackgroundMood>("repository");
  const [heroEntered, setHeroEntered] = useState<boolean>(false);
  const handleLoaderEntering = useCallback(() => setHeroEntered(true), []);

  const progressBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    queueMicrotask(() => setReducedMotion(mq.matches));
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Zero-re-render, zero-layout-thrash scroll progress indicator
  useEffect(() => {
    if (typeof window === "undefined") return;
    let maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    let rafId = 0;

    const updateBar = () => {
      rafId = 0;
      const bar = progressBarRef.current;
      if (!bar) return;
      const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      bar.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateBar);
    };

    const onResize = () => {
      maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      onScroll();
    };

    updateBar();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(onResize);
      ro.observe(document.documentElement);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
    };
  }, []);

  // Section-specific background mood & stage marker via IntersectionObserver
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const sections = NAV_LINKS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const matched = NAV_LINKS.find((n) => n.id === entry.target.id);
            if (matched) {
              setActiveSectionId(matched.id);
              setBgMood(matched.mood);
            }
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.05 },
    );

    for (const s of sections) obs.observe(s);
    return () => obs.disconnect();
  }, []);

  const primaryHref = isSignedIn ? "/dashboard" : "/sign-up";
  const primaryLabel = isSignedIn ? "Open workspace" : "Analyze a repository";

  const activeExample =
    CODE_TO_EXPLAIN_EXAMPLES.find((item) => item.id === activeExampleId) ??
    CODE_TO_EXPLAIN_EXAMPLES[0];

  function handleNavClick(href: string) {
    setMenuOpen(false);
    const el = document.querySelector(href);
    if (el) {
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  return (
    <div className="relative min-h-screen bg-[#02050d] text-[#f8fafc] selection:bg-sky-400/25">
      <LogoLoader onEntering={handleLoaderEntering} />
      <AmbientBackground mood={bgMood} reducedMotion={reducedMotion} />
      <CustomCursor reducedMotion={reducedMotion} />

      {/* GPU-composited top scroll progress rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400 will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Contoured Top Navigation */}
      <header className="sticky top-0 z-40 px-3 sm:px-6">
        {/* Soft atmospheric top fade into the hero backdrop (no flat horizontal seam) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -bottom-8 bg-gradient-to-b from-[#02050d]/95 via-[#02050d]/60 to-transparent"
        />

        <div className="relative mx-auto max-w-7xl rounded-b-2xl border-x border-b border-white/[0.09] bg-[#060b18]/92 shadow-[0_20px_48px_-22px_rgba(2,6,23,0.95),inset_0_-1px_0_rgba(56,189,248,0.1)] backdrop-blur-md">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 bottom-0 h-px bg-gradient-to-r from-transparent via-sky-400/25 to-transparent"
          />

          <div className="grid h-[62px] grid-cols-[1fr_auto] items-center gap-2.5 px-3.5 sm:gap-4 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
            <Link
              href="/"
              className="group flex w-fit shrink-0 items-center gap-2 text-slate-100 transition-opacity hover:opacity-90 sm:gap-2.5"
            >
              <BrandLogo className="h-5 w-5 shrink-0 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-105" />
              <span className="whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight text-slate-100 sm:text-sm">
                explain-codebase
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center justify-center md:flex"
            >
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#030712]/80 p-1">
                {NAV_LINKS.map((item) => {
                  const isCurrent = activeSectionId === item.id;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={() => handleNavClick(item.href)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                        isCurrent
                          ? "bg-[#0d162b] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full transition-opacity duration-200 ${
                          isCurrent ? "bg-sky-400 opacity-100" : "bg-sky-400 opacity-0"
                        }`}
                      />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="flex shrink-0 items-center justify-end gap-2.5">
              {!isSignedIn && (
                <Link
                  href="/sign-in"
                  className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.04] hover:text-white sm:inline-flex"
                >
                  Sign in
                </Link>
              )}
              <Link
                href={primaryHref}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-[#02050d] transition-colors hover:bg-white sm:text-sm"
              >
                {isSignedIn ? "Workspace" : "Analyze repo"}
                <span aria-hidden="true">→</span>
              </Link>
              {isSignedIn && <UserButton />}

              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label="Toggle navigation menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0b1326] font-mono text-sm text-slate-200 md:hidden"
              >
                {menuOpen ? "×" : "="}
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="relative mx-auto mt-1.5 max-w-7xl rounded-2xl border border-white/[0.1] bg-[#060c1a] p-3 shadow-2xl md:hidden">
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const isCurrent = activeSectionId === item.id;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => handleNavClick(item.href)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                      isCurrent
                        ? "bg-[#0d162b] text-white"
                        : "text-slate-300 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span>{item.label}</span>
                    {isCurrent && (
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                    )}
                  </button>
                );
              })}
              {!isSignedIn && (
                <Link
                  href="/sign-in"
                  className="rounded-xl px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/[0.04]"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* SECTION 1 — Hero with Line Reveal & Central Chronological Visualization */}
        <section
          id="overview"
          className="relative overflow-hidden pb-20 pt-14 sm:pb-28 sm:pt-20 lg:pb-32 lg:pt-24"
        >
          {/* Controlled deep atmospheric wash transitioning smoothly from header */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_78%_55%_at_50%_-8%,rgba(56,189,248,0.095),rgba(99,102,241,0.045)_48%,transparent_78%)]"
          />

          <div
            className={`relative mx-auto max-w-7xl px-5 transition-[opacity,transform,filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-8 ${
              heroEntered || reducedMotion
                ? "scale-100 opacity-100 blur-0"
                : "scale-[0.985] opacity-0 blur-[4px]"
            }`}
          >
            <ScrollReveal reducedMotion={reducedMotion}>
              <div className="max-w-4xl">
                <div
                  className={`font-mono text-xs font-medium tracking-[0.2em] text-sky-400 uppercase ${
                    heroEntered ? "animate-hero-sub" : "opacity-0"
                  }`}
                  style={{ animationDelay: "40ms" }}
                >
                  Static AST · Browser Graph · Commit-Pinned Cache
                </div>

                {/* Word-by-word masked reveal headline */}
                <h1 className="mt-5 text-5xl font-semibold tracking-[-0.035em] text-white sm:text-6xl lg:text-[4.6rem] lg:leading-[1.04]">
                  <span className="block">
                    {["Read", "any", "repository"].map((word, idx) => (
                      <span
                        key={word}
                        className="mr-[0.26em] inline-block overflow-hidden align-bottom pb-[0.06em]"
                      >
                        <span
                          className={heroEntered ? "animate-hero-word" : "inline-block opacity-0"}
                          style={{ animationDelay: `${80 + idx * 70}ms` }}
                        >
                          {word}
                        </span>
                      </span>
                    ))}
                  </span>
                  <span className="block">
                    {["from", "entry", "point", "to", "schema."].map((word, idx) => (
                      <span
                        key={word}
                        className="mr-[0.26em] inline-block overflow-hidden align-bottom pb-[0.08em]"
                      >
                        <span
                          className={`inline-block bg-gradient-to-r from-slate-200 via-sky-300 to-indigo-200 bg-clip-text text-transparent transition-transform duration-300 hover:-translate-y-0.5 hover:brightness-125 ${
                            heroEntered ? "animate-text-shimmer" : "opacity-0"
                          }`}
                          style={{ animationDelay: `${290 + idx * 65}ms` }}
                        >
                          {word}
                        </span>
                      </span>
                    ))}
                  </span>
                </h1>

                <p
                  className={`mt-6 max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl ${
                    heroEntered ? "animate-hero-sub" : "opacity-0"
                  }`}
                  style={{ animationDelay: "520ms" }}
                >
                  Parse TypeScript and framework imports against tsconfig.json, fold folder
                  trees directly in the browser, and inspect explanations grounded in
                  verified one-hop neighbors.
                </p>

                <div
                  className={`mt-8 flex flex-wrap items-center gap-4 ${
                    heroEntered ? "animate-hero-sub" : "opacity-0"
                  }`}
                  style={{ animationDelay: "620ms" }}
                >
                  <Link
                    href={primaryHref}
                    data-cursor-label="Open"
                    className="group relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-slate-100 px-6 py-3 text-sm font-semibold text-[#02050d] shadow-[0_12px_28px_-8px_rgba(148,163,184,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white active:translate-y-0 sm:text-base"
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-sky-300/45 to-transparent transition-transform duration-700 group-hover:translate-x-full ${
                        heroEntered ? "animate-cta-sheen" : "-translate-x-full"
                      }`}
                    />
                    <span className="relative">{primaryLabel}</span>
                    <span aria-hidden="true" className="relative transition-transform duration-200 group-hover:translate-x-0.5">
                      →
                    </span>
                  </Link>
                  <button
                    type="button"
                    data-cursor-label="Inspect"
                    onClick={() => handleNavClick("#workflow")}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/14 bg-white/[0.03] px-5 py-3 text-sm font-medium text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400/45 hover:bg-white/[0.06] hover:text-white active:translate-y-0 sm:text-base"
                  >
                    Inspect pipeline
                  </button>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal reducedMotion={reducedMotion} delayMs={60}>
              <div
                className={`mt-14 sm:mt-16 ${
                  heroEntered ? "animate-hero-stage" : "opacity-0"
                }`}
                style={{ animationDelay: "700ms" }}
              >
                <HeroArchitectureStage reducedMotion={reducedMotion} />
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* SECTION 2 — 5-Stage Chronological Scroll Narrative */}
        <ScrollArchitectureNarrative reducedMotion={reducedMotion} />

        {/* SECTION 3 — Code-to-Explanation Module Inspector */}
        <section
          id="architecture"
          className="relative py-24 sm:py-32"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="max-w-3xl space-y-4">
              <ScrollReveal reducedMotion={reducedMotion}>
                <div className="font-mono text-xs font-medium tracking-[0.2em] text-sky-400 uppercase">
                  Code-to-Explanation Inspector
                </div>
              </ScrollReveal>
              <ScrollReveal reducedMotion={reducedMotion} delayMs={70}>
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl">
                  Every summary traces to real files and verified edges.
                </h2>
              </ScrollReveal>
              <ScrollReveal reducedMotion={reducedMotion} delayMs={140}>
                <p className="text-lg leading-relaxed text-slate-300 sm:text-xl">
                  Select a core module from Explain Codebase to inspect its AST inputs,
                  source lines, and commit-pinned architectural note.
                </p>
              </ScrollReveal>
            </div>

            <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:items-start">
              {/* Left: Real codebase module selector */}
              <div className="space-y-3 lg:col-span-5">
                {CODE_TO_EXPLAIN_EXAMPLES.map((example, idx) => {
                  const isSelected = example.id === activeExample.id;
                  return (
                    <ScrollReveal
                      key={example.id}
                      reducedMotion={reducedMotion}
                      delayMs={idx * 65}
                    >
                      <button
                        type="button"
                        data-cursor-label="Inspect"
                        onClick={() => setActiveExampleId(example.id)}
                        className={`w-full rounded-2xl border p-5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                          isSelected
                            ? "lg:translate-x-1 border-sky-400/55 bg-[#0b1324] shadow-[0_22px_50px_-22px_rgba(56,189,248,0.45),inset_0_1px_0_rgba(125,211,252,0.2)]"
                            : "border-white/8 bg-[#080d17]/80 hover:-translate-y-0.5 hover:border-white/22"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-sky-400 uppercase">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${
                                isSelected ? "animate-node-beacon bg-sky-400" : "bg-slate-600"
                              }`}
                            />
                            {example.role}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {example.inputs.length} in · {example.outputs.length} out
                          </span>
                        </div>
                        <div className="mt-2 font-mono text-sm font-semibold text-white">
                          {example.path}
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-400">
                          <span className="text-slate-500">imports:</span>
                          {example.inputs.map((inp) => (
                            <span
                              key={inp}
                              className="rounded border border-white/10 bg-white/[0.03] px-2 py-0.5 text-slate-300"
                            >
                              {inp.replace("src/lib/", "")}
                            </span>
                          ))}
                        </div>
                      </button>
                    </ScrollReveal>
                  );
                })}
              </div>

              {/* Right: Grounded source snippet + explanation */}
              <div className="min-w-0 lg:col-span-7">
                <ScrollReveal reducedMotion={reducedMotion} delayMs={90}>
                  <div
                    key={activeExample.id}
                    className="animate-panel-swap overflow-hidden rounded-2xl border border-white/12 bg-[#070c16]/95 shadow-[0_32px_80px_-24px_rgba(2,6,23,0.95),inset_0_1px_0_rgba(255,255,255,0.08)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b111e] px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="animate-node-beacon h-2 w-2 rounded-full bg-sky-400" />
                        <span className="font-mono text-xs font-semibold text-white sm:text-sm">
                          {activeExample.path}
                        </span>
                      </div>
                      <span className="rounded bg-sky-400/12 px-2.5 py-0.5 font-mono text-[11px] font-medium text-sky-300">
                        {activeExample.role}
                      </span>
                    </div>

                    <div className="border-b border-white/8 bg-[#050811] px-5 py-4 font-mono text-xs leading-6 text-slate-200 sm:text-[13px]">
                      {activeExample.code.map((line, i) => (
                        <div
                          key={`${activeExample.id}-${i}`}
                          className="flex gap-4 overflow-x-auto rounded px-1.5 transition-colors hover:bg-white/[0.04]"
                        >
                          <span className="w-4 shrink-0 select-none text-right text-slate-600">
                            {i + 1}
                          </span>
                          <span className="whitespace-pre text-slate-100">{line}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-4 p-5 sm:p-6">
                      <div>
                        <div className="font-mono text-[11px] tracking-[0.16em] text-sky-400 uppercase">
                          Grounded Summary
                        </div>
                        <p className="mt-2 text-base leading-relaxed text-slate-200">
                          {activeExample.explanation}
                        </p>
                      </div>

                      <div className="grid gap-3 border-t border-white/8 pt-4 sm:grid-cols-2">
                        {activeExample.neighborNotes.map((note) => (
                          <div
                            key={note}
                            className="rounded-xl border border-white/8 bg-white/[0.02] px-3.5 py-2.5 text-xs leading-relaxed text-slate-300"
                          >
                            {note}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4 — Closing Workspace Access */}
        <section
          id="start"
          className="relative overflow-hidden py-24 sm:py-32"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-[radial-gradient(ellipse_65%_65%_at_50%_100%,rgba(56,189,248,0.12),transparent_75%)]"
          />

          <div className="relative mx-auto max-w-4xl px-5 text-center sm:px-8">
            <ScrollReveal reducedMotion={reducedMotion}>
              <div className="font-mono text-xs font-medium tracking-[0.2em] text-sky-400 uppercase">
                Org-Scoped Postgres RLS
              </div>
            </ScrollReveal>
            <ScrollReveal reducedMotion={reducedMotion} delayMs={70}>
              <h2 className="mt-5 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
                Connect a repository and inspect its architecture.
              </h2>
            </ScrollReveal>
            <ScrollReveal reducedMotion={reducedMotion} delayMs={140}>
              <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl">
                Sign in with Clerk, index a public GitHub codebase at its commit SHA,
                and walk its verified dependency map in the browser.
              </p>
            </ScrollReveal>

            <ScrollReveal reducedMotion={reducedMotion} delayMs={200}>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                {!isSignedIn && (
                  <Link
                    href="/sign-in"
                    className="rounded-lg border border-white/14 bg-white/[0.03] px-6 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white sm:text-base"
                  >
                    Sign in
                  </Link>
                )}
                <Link
                  href={primaryHref}
                  data-cursor-label="Open"
                  className="group relative inline-flex items-center gap-2 overflow-hidden rounded-lg bg-slate-100 px-7 py-3 text-sm font-semibold text-[#02050d] shadow-xl transition-colors hover:bg-white sm:text-base"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-sky-300/35 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                  />
                  <span className="relative">{primaryLabel}</span>
                  <span aria-hidden="true" className="relative">
                    →
                  </span>
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      <footer className="relative z-10 bg-gradient-to-b from-transparent to-[#02050d] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-sm text-slate-500 sm:flex-row sm:px-8">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="h-4 w-4" />
            <span className="font-mono text-slate-400">explain-codebase</span>
          </div>
          <p>ts-morph AST resolution · Browser graph folding · Clerk + Supabase RLS</p>
        </div>
      </footer>
    </div>
  );
}
