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
    <div className="border-b border-border">
      <form action={action} className="flex items-center gap-2 px-3 py-2">
        <input
          name="repoUrl"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://github.com/owner/repository"
          aria-label="Public GitHub repository URL"
          className="min-w-0 flex-1 rounded-sm border border-border bg-surface px-2 py-1 font-mono text-[11px] placeholder:text-muted-foreground focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-sm bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-foreground disabled:opacity-50"
        >
          {pending ? "Starting…" : "Analyse"}
        </button>
      </form>
      {state?.error ? (
        <p role="alert" className="px-3 pb-2 text-[11px]">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
