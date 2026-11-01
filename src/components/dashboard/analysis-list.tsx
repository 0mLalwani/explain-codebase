"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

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
  "grid grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)_9rem] items-baseline gap-x-4 border-b border-border px-3";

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
  /*
    The server can only format UTC. The viewer's zone is a browser value, so it
    is read through useSyncExternalStore: hydration uses the server snapshot and
    React re-renders with the real zone right after, with no mismatch in between.
  */
  const timeZone = useSyncExternalStore(
    subscribeToNothing,
    viewerTimeZone,
    serverTimeZone,
  );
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
    <div className="min-h-0 overflow-auto">
      <div
        className={`${COLUMNS} py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground`}
      >
        <span>Repository</span>
        <span>State</span>
        <span>Detail</span>
        <span>Created</span>
      </div>
      {rows.map((row) => {
        const stale = isStale(
          row.status,
          row.startedAt ?? row.createdAt,
          now,
        );
        const detail = detailOf(row, stale);

        return (
          <Link
            key={row.id}
            href={`/analyses/${row.id}`}
            className={`${COLUMNS} py-2 hover:bg-surface-muted`}
          >
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-xs">{row.project.name}</span>
              <span className="truncate font-mono text-[11px] text-muted-foreground">
                {withoutProtocol(row.project.repoUrl)}
              </span>
            </span>
            <span className="font-mono text-[11px]">
              {stale ? "stale" : row.status}
            </span>
            <span
              className="truncate font-mono text-[11px] text-muted-foreground"
              title={detail}
            >
              {detail}
            </span>
            <time
              dateTime={row.createdAt}
              title={fullTimestamp(row.createdAt, timeZone)}
              className="font-mono text-[11px] text-muted-foreground"
            >
              {timestamp(row.createdAt, timeZone)}
            </time>
          </Link>
        );
      })}
    </div>
  );
}

/*
  Nothing ever changes the viewer's zone during a session, so there is nothing
  to subscribe to; the snapshot just has to be stable between reads.
*/
function subscribeToNothing(): () => void {
  return () => undefined;
}

function viewerTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function serverTimeZone(): string {
  return "UTC";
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
