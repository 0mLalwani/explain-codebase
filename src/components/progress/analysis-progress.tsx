"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { rerunAnalysis } from "@/lib/analyses/actions";
import type { AnalysisStatus, AnalysisSummary } from "@/lib/analyses/detail";
import {
  ANALYSIS_STAGE_EVENT,
  analysisTopic,
  readAnalysisStageEvent,
} from "@/lib/analyses/realtime";
import { isStale } from "@/lib/analyses/stale";
import { withoutProtocol } from "@/lib/format";
import {
  isPipelineStage,
  PIPELINE_STAGES,
  type PipelineStage,
} from "@/lib/pipeline/types";
import { useSupabaseBrowserClient } from "@/lib/supabase/browser";

/*
  Four named stages, driven by the database. The server render supplies the
  stage the run is in now; the channel supplies every move after that. When the
  run ends the page asks the server again, so the failure reason and the map
  come from the row rather than from a socket message.
*/
export function AnalysisProgress({
  analysis,
  now: initialNow,
}: {
  analysis: AnalysisSummary;
  /** The server's clock, so hydration and the first paint agree. */
  now: number;
}) {
  const router = useRouter();
  const supabase = useSupabaseBrowserClient();

  const initialStage = isPipelineStage(analysis.stage) ? analysis.stage : null;
  const [status, setStatus] = useState<AnalysisStatus>(analysis.status);
  const [stage, setStage] = useState<PipelineStage | null>(initialStage);
  const [message, setMessage] = useState<string | null>(analysis.stageMessage);
  const [messages, setMessages] = useState<
    Partial<Record<PipelineStage, string>>
  >(
    initialStage !== null && analysis.stageMessage !== null
      ? { [initialStage]: analysis.stageMessage }
      : {},
  );
  const [now, setNow] = useState(initialNow);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (status !== "parsing") return;

    const channel = supabase
      .channel(analysisTopic(analysis.id), { config: { private: true } })
      .on("broadcast", { event: ANALYSIS_STAGE_EVENT }, ({ payload }) => {
        const event = readAnalysisStageEvent(payload);
        if (event === null) return;

        const nextStage = event.stage;
        const nextMessage = event.message;

        setStatus(event.status);
        setMessage(nextMessage);

        if (nextStage !== null) {
          setStage(nextStage);
          if (nextMessage !== null) {
            setMessages((previous) => ({
              ...previous,
              [nextStage]: nextMessage,
            }));
          }
        }

        if (event.status === "ready" || event.status === "failed") {
          router.refresh();
        }
      })
      .subscribe((channelStatus) => {
        /*
          The response left before the socket opened, so a fast run can finish
          in the gap. One read when the channel is live catches the page up;
          after that the messages are the updates.
        */
        if (channelStatus === "SUBSCRIBED") router.refresh();
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, analysis.id, status, router]);

  const startedAt = Date.parse(analysis.startedAt ?? analysis.createdAt);
  const stale = isStale(
    status,
    analysis.startedAt ?? analysis.createdAt,
    now,
  );
  const minutes = Number.isFinite(startedAt)
    ? Math.max(1, Math.floor((now - startedAt) / 60_000))
    : 0;
  const currentIndex = stage === null ? -1 : PIPELINE_STAGES.indexOf(stage);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-baseline justify-between gap-4 border-b border-border px-3 py-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-xs">{analysis.project.name}</span>
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {withoutProtocol(analysis.project.repoUrl)}
          </span>
        </div>
        <span className="font-mono text-[11px]">{status}</span>
      </header>

      <div className="min-h-0 overflow-auto px-3 py-4">
        <div className="max-w-2xl">
          <ol className="border border-border">
            {PIPELINE_STAGES.map((name, index) => {
              const isCurrent = name === stage;
              const isDone = status === "ready" || index < currentIndex;
              const isFailedHere = status === "failed" && isCurrent;
              const text = messages[name] ?? (isCurrent ? message : null);

              return (
                <li
                  key={name}
                  className={`grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] items-baseline gap-x-3 border-b border-border px-3 py-1.5 last:border-b-0 ${
                    isCurrent && status === "parsing" ? "bg-surface-muted" : ""
                  }`}
                >
                  <span className="font-mono text-[11px]">{name}</span>
                  <span
                    className="truncate font-mono text-[11px] text-muted-foreground"
                    title={text ?? undefined}
                  >
                    {text ?? ""}
                  </span>
                  <span className="text-right font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    {isFailedHere
                      ? "failed"
                      : isDone
                        ? "done"
                        : isCurrent
                          ? "running"
                          : "waiting"}
                  </span>
                </li>
              );
            })}
          </ol>

          {status === "failed" ? (
            <div className="mt-3 border border-border px-3 py-2">
              <p className="text-xs">
                Failed at{" "}
                <span className="font-mono">{stage ?? "an unknown stage"}</span>.
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                {analysis.failureReason ?? "No reason was recorded."}
              </p>
              <RerunForm analysisId={analysis.id} />
            </div>
          ) : null}

          {stale ? (
            <div className="mt-3">
              <p className="text-[11px] text-muted-foreground">
                No stage has moved in {Math.round(minutes)} minutes. Nothing
                here has a timeout, so this run may have stopped.
              </p>
              <RerunForm analysisId={analysis.id} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function RerunForm({ analysisId }: { analysisId: string }) {
  return (
    <form action={rerunAnalysis} className="mt-2">
      <input type="hidden" name="analysisId" value={analysisId} />
      <button
        type="submit"
        className="rounded-sm border border-border px-2 py-1 text-[11px] hover:border-accent hover:text-accent"
      >
        Re-run
      </button>
    </form>
  );
}
