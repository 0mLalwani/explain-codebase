"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { rerunAnalysis } from "@/lib/analyses/actions";
import { explainTarget, loadExplanation } from "@/lib/ai/actions";
import type { ExplanationView, StaleInfo } from "@/lib/ai/types";
import {
  fileNeighbourPaths,
  folderNeighbourPaths,
  targetKey,
  type ExplanationTarget,
} from "@/lib/explain/targets";
import type { FoldResult } from "@/lib/graph/fold";
import type { ParsedEdge } from "@/lib/parser/types";
import { messageOf } from "@/lib/pipeline/errors";

import { ExplanationBody } from "./explanation-body";
import type { Selection } from "./types";

/*
  Reading an explanation and writing one are separate actions. Opening a file
  that already has one reads the cache and shows it; only Explain can spend a
  model call. Moving the selection away and back is therefore a database read,
  not a second click and not a second generation.
*/

export type ExplanationPaneProps = {
  analysisId: string;
  selection: Selection | null;
  edges: readonly ParsedEdge[];
  folded: FoldResult;
  onSelectFile: (path: string) => void;
};

type Entry =
  | { status: "loading" }
  | { status: "missing" }
  | ExplanationView;

function StaleNotice({
  stale,
  analysisId,
  kind,
}: {
  stale: StaleInfo;
  analysisId: string;
  kind: "file" | "folder";
}) {
  const messages: string[] = [];

  if (!stale.checked) {
    messages.push(
      `Could not check whether this is still current: ${stale.checkError ?? "unknown error"}.`,
    );
  } else {
    if (stale.fileChanged) {
      messages.push(
        kind === "file"
          ? "This file has changed since the analysis."
          : "Files in this folder have changed since the analysis.",
      );
    }
    if (stale.repoMoved) {
      messages.push(
        `The repository has moved past the analysed commit ${stale.analysedSha.slice(0, 7)}.`,
      );
    }
  }

  if (messages.length === 0) return null;

  return (
    <div className="border-b border-border bg-surface-muted px-3 py-2">
      {messages.map((message) => (
        <p
          key={message}
          className="text-[10px] leading-snug text-muted-foreground"
        >
          {message}
        </p>
      ))}
      <form action={rerunAnalysis} className="mt-1.5">
        <input type="hidden" name="analysisId" value={analysisId} />
        <button
          type="submit"
          className="rounded-sm border border-border px-2 py-0.5 text-[10px] hover:border-accent hover:text-accent"
        >
          Re-analyse
        </button>
      </form>
    </div>
  );
}

export function ExplanationPane({
  analysisId,
  selection,
  edges,
  folded,
  onSelectFile,
}: ExplanationPaneProps) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  /* The key being written, so only that target's button reads as in progress. */
  const [busyKey, setBusyKey] = useState<string | null>(null);
  /* Keys with a settled answer; a revisit reads this instead of the database. */
  const answered = useRef(new Set<string>());
  /* Keys a read is already running for, so a fast back-and-forth is one read. */
  const inFlight = useRef(new Set<string>());
  const explicit = useRef(new Set<string>());

  const target = useMemo<ExplanationTarget | null>(() => {
    if (selection === null) return null;

    return selection.kind === "file"
      ? { kind: "file", path: selection.path }
      : { kind: "folder", id: selection.id };
  }, [selection]);

  const key = target === null ? null : targetKey(target);

  /*
    The link set is the prompt's path set. Both are one hop over the same edge
    list, so a path the model was not handed cannot become a link.
  */
  const knownPaths = useMemo(() => {
    if (selection === null) return new Set<string>();

    return new Set(
      selection.kind === "file"
        ? fileNeighbourPaths(edges, selection.path).shown
        : folderNeighbourPaths(folded, edges, selection.id).shown,
    );
  }, [selection, edges, folded]);

  useEffect(() => {
    if (target === null || key === null) return;
    if (answered.current.has(key) || inFlight.current.has(key)) return;

    const requestTarget = target;
    const cacheKey = key;
    const pending = inFlight.current;
    pending.add(cacheKey);

    let cancelled = false;
    setEntries((previous) => ({
      ...previous,
      [cacheKey]: { status: "loading" },
    }));

    loadExplanation(analysisId, requestTarget)
      .then((result) => {
        if (cancelled) return;
        // An explicit Explain already owns this key; its answer is newer than
        // the cache read that was in flight when it was clicked.
        if (explicit.current.has(cacheKey)) return;

        answered.current.add(cacheKey);
        setEntries((previous) => ({
          ...previous,
          [cacheKey]:
            result === null
              ? { status: "missing" }
              : {
                  status: "ready",
                  body: result.body,
                  cached: true,
                  stale: null,
                },
        }));
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        // A failed read is worth retrying on the next visit, so it is not
        // remembered as answered. A missing explanation is, because the
        // answer would be the same until Explain writes one.
        setEntries((previous) => ({
          ...previous,
          [cacheKey]: { status: "error", message: messageOf(error) },
        }));
      })
      .finally(() => {
        pending.delete(cacheKey);
      });

    return () => {
      cancelled = true;
      pending.delete(cacheKey);
    };
  }, [analysisId, key, target]);

  const onExplain = async () => {
    if (target === null || key === null || busyKey !== null) return;

    const requestTarget = target;
    const cacheKey = key;
    explicit.current.add(cacheKey);
    setBusyKey(cacheKey);
    setEntries((previous) => ({
      ...previous,
      [cacheKey]: { status: "loading" },
    }));

    try {
      const result = await explainTarget(analysisId, requestTarget);
      answered.current.add(cacheKey);
      setEntries((previous) => ({ ...previous, [cacheKey]: result }));
    } catch (error) {
      setEntries((previous) => ({
        ...previous,
        [cacheKey]: { status: "error", message: messageOf(error) },
      }));
    } finally {
      setBusyKey(null);
    }
  };

  if (selection === null || target === null || key === null) {
    return (
      <div className="px-3 py-3">
        <p className="text-[11px]">Select a file or folder to explain.</p>
      </div>
    );
  }

  const entry = entries[key];
  const targetLabel =
    selection.kind === "file"
      ? selection.path
      : selection.id === "."
        ? "Repository root"
        : selection.id;

  return (
    <div>
      <header className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0">
          <p className="text-[10px] text-muted-foreground">
            {selection.kind === "file" ? "File" : "Folder"}
          </p>
          <p className="break-all font-mono text-[11px]">{targetLabel}</p>
        </div>
        <button
          type="button"
          onClick={onExplain}
          disabled={busyKey !== null}
          className="shrink-0 rounded-sm border border-border px-2 py-1 text-[11px] hover:border-accent hover:text-accent disabled:opacity-50"
        >
          {busyKey === key ? "…" : "Explain"}
        </button>
      </header>

      {entry === undefined || entry.status === "loading" ? (
        <p className="px-3 py-3 text-[11px] text-muted-foreground">Reading…</p>
      ) : entry.status === "missing" ? (
        <div className="px-3 py-3">
          <p className="text-[11px]">No explanation yet.</p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Click Explain to write one from this{" "}
            {selection.kind === "file" ? "file" : "folder"}&apos;s real
            neighbours.
          </p>
        </div>
      ) : entry.status === "error" ? (
        <div className="px-3 py-3">
          <p className="text-[11px]">{entry.message}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Click Explain to try again.
          </p>
        </div>
      ) : (
        <>
          {entry.stale !== null && (
            <StaleNotice
              stale={entry.stale}
              analysisId={analysisId}
              kind={selection.kind === "file" ? "file" : "folder"}
            />
          )}

          {entry.status === "ready" ? (
            <>
              <ExplanationBody
                body={entry.body}
                knownPaths={knownPaths}
                onSelectFile={onSelectFile}
              />
              {entry.cached && (
                <p className="px-3 pb-2 font-mono text-[10px] text-muted-foreground">
                  cached
                </p>
              )}
            </>
          ) : (
            <div className="px-3 py-3">
              <p className="text-[11px]">This explanation is out of date.</p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Re-analyse the repository to explain the current file.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
