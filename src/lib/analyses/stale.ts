import type { AnalysisStatus } from "./queries";

/*
  Nothing in this app has a queue or a timeout, so a process that stops mid-run
  leaves a row saying "parsing" forever. Past a few minutes with no finish, that
  is what it means: the run is abandoned, not slow.
*/
export const STALE_AFTER_MS = 5 * 60 * 1000;

export function isStale(
  status: AnalysisStatus,
  since: string | null,
  now: number,
): boolean {
  if (status !== "parsing" || since === null) return false;

  const started = Date.parse(since);
  return Number.isFinite(started) && now - started > STALE_AFTER_MS;
}
