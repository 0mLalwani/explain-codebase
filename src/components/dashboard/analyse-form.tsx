"use client";

import { useActionState } from "react";

import { startAnalysis, type StartState } from "@/lib/analyses/actions";

/*
  The form starts a run and navigates. Errors that happen before a row exists
  (a bad URL, no organization) belong here; anything after that is the run's
  own business and shows up on the progress page.
*/
export function AnalyseForm() {
  const [state, action, pending] = useActionState<StartState, FormData>(
    startAnalysis,
    null,
  );

  return (
    <section
      aria-labelledby="analyse-repo-heading"
      className="rounded-xl border border-border bg-surface-muted/45 p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="analyse-repo-heading"
          className="text-sm font-semibold tracking-tight text-foreground sm:text-base"
        >
          Analyze a public repository
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Paste a public GitHub repository URL to index TypeScript and JavaScript
          modules into an interactive dependency graph.
        </p>
      </div>

      <form
        action={action}
        className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
      >
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
          <svg
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground"
          >
            <path
              d="M5.5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm0 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm5-3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM5.5 6.5v3m0-3c0 1.5 1.5 1.5 3.5 1.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
          <input
            id="repo-url-input"
            name="repoUrl"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://github.com/owner/repository"
            aria-label="Public GitHub repository URL"
            className="h-full min-w-0 flex-1 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground/75 focus:outline-none sm:text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <>
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent-foreground/30 border-t-accent-foreground"
              />
              <span>Starting…</span>
            </>
          ) : (
            <span>Analyse</span>
          )}
        </button>
      </form>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-mono text-[11px]">
          Format: https://github.com/owner/repository
        </span>
        <span className="text-[11px]">Visible to everyone in the selected organization</span>
      </div>

      {state?.error ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400 sm:text-sm"
        >
          <span aria-hidden="true" className="font-mono font-semibold">
            !
          </span>
          <span>{state.error}</span>
        </div>
      ) : null}
    </section>
  );
}
