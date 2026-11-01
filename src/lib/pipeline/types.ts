export const PIPELINE_STAGES = ["fetch", "select", "parse", "store"] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

const STAGE_SET: ReadonlySet<string> = new Set(PIPELINE_STAGES);

/** Narrows a database column or a socket payload to a stage the run can be in. */
export function isPipelineStage(value: unknown): value is PipelineStage {
  return typeof value === "string" && STAGE_SET.has(value);
}
