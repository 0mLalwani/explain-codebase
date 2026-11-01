"use client";

import { useState } from "react";

import type { Coverage, SkipReason } from "@/lib/parser/types";

/*
  The map is allowed to be partial; it is not allowed to look complete. The
  collapsed line always names the figure, and collapsing is the only thing the
  control does. Nothing here is a score.
*/

const REASON_LABELS: Record<SkipReason, string> = {
  "not-source": "not source",
  "declaration-file": "declaration file",
  "symbolic-link": "symbolic link",
  unreadable: "unreadable",
};

function skippedByReason(
  coverage: Coverage,
): { reason: SkipReason; count: number }[] {
  const counts = new Map<SkipReason, number>();

  for (const file of coverage.skipped) {
    counts.set(file.reason, (counts.get(file.reason) ?? 0) + 1);
  }

  return [...counts].map(([reason, count]) => ({ reason, count }));
}

function unresolvedCount(coverage: Coverage): number {
  return Object.values(coverage.outcomes).reduce(
    (total, outcomes) => total + outcomes.unresolved,
    0,
  );
}

export function CoverageBanner({ coverage }: { coverage: Coverage }) {
  const [open, setOpen] = useState(false);

  const unresolved = unresolvedCount(coverage);
  if (coverage.filesParsed === coverage.filesFound && unresolved === 0) {
    return null;
  }

  const files =
    coverage.filesParsed === coverage.filesFound
      ? `all ${coverage.filesFound} files parsed`
      : `${coverage.filesParsed} of ${coverage.filesFound} files parsed`;

  const skipped = skippedByReason(coverage);
  const examples = coverage.failures
    .filter((failure) => failure.outcome === "unresolved")
    .slice(0, 8);

  return (
    <div className="shrink-0 border-b border-border bg-surface-muted">
      <div className="flex items-baseline gap-3 px-3 py-1.5">
        <p className="min-w-0 font-mono text-[11px]">
          Partial map — {files}
          {unresolved > 0
            ? ` · ${unresolved} unresolved import${unresolved === 1 ? "" : "s"}`
            : ""}
        </p>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((previous) => !previous)}
          className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
        >
          {open ? "Hide" : "Details"}
        </button>
      </div>

      {open ? (
        <div className="max-h-48 overflow-auto border-t border-border px-3 py-2">
          {skipped.length > 0 ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {skipped.map(({ reason, count }) => (
                <div key={reason} className="contents">
                  <dt className="font-mono text-[11px] text-muted-foreground">
                    {count}
                  </dt>
                  <dd className="text-[11px]">
                    {REASON_LABELS[reason]} file{count === 1 ? "" : "s"} not
                    parsed
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {examples.length > 0 ? (
            <div className={skipped.length > 0 ? "mt-2" : undefined}>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Imports with no edge
              </p>
              <ul className="mt-1">
                {examples.map((failure) => (
                  <li
                    key={`${failure.from}:${failure.specifier}:${failure.kind}`}
                    className="truncate font-mono text-[11px]"
                    title={`${failure.from} → ${failure.specifier}`}
                  >
                    <span className="text-muted-foreground">{failure.from}</span>{" "}
                    → {failure.specifier}
                  </li>
                ))}
              </ul>
              {coverage.failuresOmitted > 0 ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  and {coverage.failuresOmitted} more
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
