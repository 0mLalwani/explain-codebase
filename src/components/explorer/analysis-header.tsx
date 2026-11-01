import type { AnalysisSummary } from "@/lib/analyses/detail";
import { rerunAnalysis } from "@/lib/analyses/actions";
import { withoutProtocol } from "@/lib/format";

/*
  A thin bar over the map: which repository, which commit, how big the graph is,
  and the one deliberate way to run it again. Pasting the URL on the dashboard
  never does this.
*/
export function AnalysisHeader({
  analysis,
  files,
  edges,
}: {
  analysis: AnalysisSummary;
  files: number;
  edges: number;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-3 py-2">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="truncate text-xs">{analysis.project.name}</span>
        <span className="truncate font-mono text-[11px] text-muted-foreground">
          {withoutProtocol(analysis.project.repoUrl)}
        </span>
        {analysis.commitSha ? (
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
            @{analysis.commitSha.slice(0, 7)}
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="font-mono text-[11px] text-muted-foreground">
          {files} files · {edges} edges
        </span>
        <form action={rerunAnalysis}>
          <input type="hidden" name="analysisId" value={analysis.id} />
          <button
            type="submit"
            className="rounded-sm border border-border px-2 py-1 text-[11px] hover:border-accent hover:text-accent"
          >
            Re-run
          </button>
        </form>
      </div>
    </header>
  );
}
