import { isPipelineStage, type PipelineStage } from "@/lib/pipeline/types";

import type { AnalysisStatus } from "./queries";

/*
  The one thing the browser receives during a run: which stage the analysis is
  in, what it is doing, and whether the run has ended. It is not the row, so the
  page has nothing to filter and nothing to interpret.
*/
export const ANALYSIS_STAGE_EVENT = "stage";

export type AnalysisStageEvent = {
  stage: PipelineStage | null;
  message: string | null;
  status: AnalysisStatus;
};

export function analysisTopic(analysisId: string): string {
  return `analysis:${analysisId}`;
}

function statusOf(value: unknown): AnalysisStatus | null {
  switch (value) {
    case "queued":
    case "parsing":
    case "ready":
    case "failed":
      return value;
    default:
      return null;
  }
}

export function readAnalysisStageEvent(
  payload: unknown,
): AnalysisStageEvent | null {
  if (typeof payload !== "object" || payload === null) return null;

  const record = payload as Record<string, unknown>;
  const status = statusOf(record.status);
  if (status === null) return null;

  const stageValue = record.stage;
  let stage: PipelineStage | null;
  if (stageValue === null) {
    stage = null;
  } else if (isPipelineStage(stageValue)) {
    stage = stageValue;
  } else {
    return null;
  }

  const messageValue = record.message;
  let message: string | null;
  if (messageValue === null) {
    message = null;
  } else if (typeof messageValue === "string") {
    message = messageValue;
  } else {
    return null;
  }

  return { stage, message, status };
}
