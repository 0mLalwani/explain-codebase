"use client";

type EmptyAnalysesStateProps = {
  hasOrg: boolean;
};

/**
 * Purposeful dashboard empty state with a restrained AST-map schematic and a
 * direct action that focuses the repository URL input above.
 */
export function EmptyAnalysesState({ hasOrg }: EmptyAnalysesStateProps) {
  function focusRepoInput() {
    const input = document.getElementById("repo-url-input");
    if (input instanceof HTMLInputElement) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus();
    }
  }

  return (
    <section
      aria-label="Empty analyses state"
      className="flex flex-1 flex-col items-center justify-center rounded-xl border border-border bg-surface-muted/30 px-6 py-12 text-center sm:py-16"
    >
      {/* Restrained schematic of how a repository becomes an AST graph */}
      <div
        aria-hidden="true"
        className="mb-7 w-full max-w-md rounded-xl border border-border/80 bg-surface/80 p-4 shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-border/70 pb-2.5 font-mono text-[11px] text-muted-foreground">
          <span>AST dependency pipeline</span>
          <span>github.com/owner/repo</span>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 font-mono text-[11px]">
          <div className="rounded-lg border border-border bg-surface-muted/70 px-2.5 py-2 text-left">
            <div className="text-[10px] text-muted-foreground uppercase">Entry</div>
            <div className="mt-0.5 truncate text-foreground">app.tsx</div>
          </div>

          <span className="text-muted-foreground">→</span>

          <div className="rounded-lg border border-accent/35 bg-accent/10 px-2.5 py-2 text-left">
            <div className="text-[10px] text-accent uppercase">AST</div>
            <div className="mt-0.5 truncate text-foreground">imports</div>
          </div>

          <span className="text-muted-foreground">→</span>

          <div className="rounded-lg border border-border bg-surface-muted/70 px-2.5 py-2 text-left">
            <div className="text-[10px] text-muted-foreground uppercase">Module</div>
            <div className="mt-0.5 truncate text-foreground">route.ts</div>
          </div>
        </div>
      </div>

      <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
        No analyses in this organization yet
      </h2>

      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {hasOrg
          ? "Paste a public GitHub repository URL above to map imports and share the dependency graph with your organization."
          : "Select or create an organization in the top bar, then paste a public GitHub repository URL above to start."}
      </p>

      <button
        type="button"
        onClick={focusRepoInput}
        className="mt-6 inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-sm"
      >
        <span>Paste a repository URL</span>
        <span aria-hidden="true" className="font-mono text-muted-foreground">
          ↑
        </span>
      </button>
    </section>
  );
}
