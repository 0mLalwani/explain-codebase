import { auth } from "@clerk/nextjs/server";
import { Suspense } from "react";

import { AnalyseForm } from "@/components/dashboard/analyse-form";
import { AnalysisList } from "@/components/dashboard/analysis-list";
import { EmptyAnalysesState } from "@/components/dashboard/empty-analyses-state";
import {
  DashboardLoadingGate,
  DashboardReadySignal,
} from "@/components/loading/dashboard-loading-gate";
import { listAnalyses } from "@/lib/analyses/queries";
import { serverNow } from "@/lib/clock";

/*
  The list is scoped by the database, not by this file. Switching organization
  changes the session token, the token changes what the policy matches, and the
  same query returns the other team's rows.
*/
export default function DashboardPage() {
  return (
    <DashboardLoadingGate label="Loading analyses…">
      <Suspense fallback={null}>
        <Workspace />
      </Suspense>
    </DashboardLoadingGate>
  );
}

async function Workspace() {
  const [{ orgId, orgRole }, analyses] = await Promise.all([
    auth(),
    listAnalyses(),
  ]);

  const roleLabel = orgRole ? orgRole.replace(/^org:/, "") : null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[radial-gradient(ellipse_85%_35%_at_50%_0%,color-mix(in_oklab,var(--accent)_7%,transparent),transparent_70%)]">
      <DashboardReadySignal />

      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:gap-7 sm:px-6 sm:py-9">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-5">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Analyses
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Shared dependency maps and commit-pinned explanations for your workspace.
            </p>
          </div>

          <div
            title={orgId ?? "No organization selected"}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-muted/70 px-3 py-1.5 font-mono text-xs text-muted-foreground"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                orgId ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span className="max-w-[160px] truncate text-foreground sm:max-w-[220px]">
              {orgId ?? "no organization"}
            </span>
            {roleLabel ? (
              <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {roleLabel}
              </span>
            ) : null}
          </div>
        </header>

        <AnalyseForm />

        <div className="flex flex-1 flex-col">
          {analyses.length === 0 ? (
            <EmptyAnalysesState hasOrg={Boolean(orgId)} />
          ) : (
            <AnalysisList items={analyses} now={serverNow()} />
          )}
        </div>
      </div>
    </div>
  );
}
