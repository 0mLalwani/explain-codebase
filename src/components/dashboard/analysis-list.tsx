"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import type { AnalysisListItem, AnalysisStatus } from "@/lib/analyses/queries";
import {
  ANALYSIS_STAGE_EVENT,
  analysisTopic,
  readAnalysisStageEvent,
} from "@/lib/analyses/realtime";
import { isStale } from "@/lib/analyses/stale";
import { fullTimestamp, timestamp, withoutProtocol } from "@/lib/format";
import { useSupabaseBrowserClient } from "@/lib/supabase/browser";

type LiveState = {
  status: AnalysisStatus;
  stage: string | null;
  stageMessage: string | null;
};

const COLUMNS =
  "grid grid-cols-[minmax(0,1.4fr)_5.5rem_minmax(0,1fr)_7.5rem] items-center gap-x-4 border-b border-border px-4";

export function AnalysisList({
  items,
  now: initialNow,
}: {
  items: readonly AnalysisListItem[];
  /** The server's clock, so hydration and the first paint agree. */
  now: number;
}) {
  const router = useRouter();
  const supabase = useSupabaseBrowserClient();
  const [live, setLive] = useState<Record<string, LiveState>>({});
  const [now, setNow] = useState(initialNow);
  // One catch-up read per mount: a run can end between the server render and
  // the socket opening.
  const caughtUp = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const rows = useMemo(
    () =>
      items.map((item) => {
        const update = live[item.id];
        return update ? { ...item, ...update } : item;
      }),
    [items, live],
  );

  // Only a run that is still going can say anything new. Finished rows stay as
  // the server rendered them.
  const watching = rows
    .filter((row) => row.status === "parsing")
    .map((row) => row.id)
    .join(",");

  useEffect(() => {
    if (watching === "") return;

    const channels = watching.split(",").map((id) =>
      supabase
        .channel(analysisTopic(id), { config: { private: true } })
        .on("broadcast", { event: ANALYSIS_STAGE_EVENT }, ({ payload }) => {
          const event = readAnalysisStageEvent(payload);
          if (event === null) return;

          setLive((previous) => ({
            ...previous,
            [id]: {
              status: event.status,
              stage: event.stage,
              stageMessage: event.message,
            },
          }));

          // The payload carries no failure reason; the row does.
          if (event.status === "ready" || event.status === "failed") {
            router.refresh();
          }
        })
        .subscribe((channelStatus) => {
          if (channelStatus === "SUBSCRIBED" && !caughtUp.current) {
            caughtUp.current = true;
            router.refresh();
          }
        }),
    );

    return () => {
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [supabase, watching, router]);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-muted/25">
      <div
        className={`${COLUMNS} bg-surface-muted/60 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground`}
      >
        <span>Repository</span>
        <span>Status</span>
        <span className="hidden sm:block">Detail</span>
        <span className="text-right">Created</span>
      </div>
      <div className="divide-y divide-border/70">
        {rows.map((row) => {
          const stale = isStale(
            row.status,
            row.startedAt ?? row.createdAt,
            now,
          );
          const detail = detailOf(row, stale);
          const dotColor = stale
            ? "bg-amber-400"
            : row.status === "ready"
              ? "bg-emerald-400"
              : row.status === "failed"
                ? "bg-red-400"
                : "animate-pulse bg-accent";

          return (
            <Link
              key={row.id}
              href={`/analyses/${row.id}`}
              className="grid grid-cols-[minmax(0,1.4fr)_5.5rem_minmax(0,1fr)_7.5rem] items-center gap-x-4 px-4 py-3 transition-colors hover:bg-surface-muted/60"
            >
              <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2.5">
                <span className="truncate text-sm font-medium text-foreground">
                  {row.project.name}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {withoutProtocol(row.project.repoUrl)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-foreground">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                <span>{stale ? "stale" : row.status}</span>
              </span>
              <span
                className="hidden truncate font-mono text-xs text-muted-foreground sm:block"
                title={detail}
              >
                {detail || "—"}
              </span>
              {/* The time is formatted in the viewer's zone, so the server render
                  and the browser's first paint differ by design. */}
              <time
                dateTime={row.createdAt}
                title={fullTimestamp(row.createdAt)}
                suppressHydrationWarning
                className="text-right font-mono text-xs text-muted-foreground"
              >
                {timestamp(row.createdAt)}
              </time>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function detailOf(row: AnalysisListItem, stale: boolean): string {
  if (row.status === "failed") return row.failureReason ?? "";

  if (row.status === "parsing") {
    const stage = row.stage ?? "";
    const message = row.stageMessage ?? "";
    const text = [stage, message].filter((part) => part !== "").join(" · ");

    if (stale) return text === "" ? "no update" : `${text} · no update`;
    return text;
  }

  if (row.status === "ready") {
    return row.commitSha ? row.commitSha.slice(0, 7) : "";
  }

  return "";
}
