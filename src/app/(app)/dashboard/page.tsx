import { auth } from "@clerk/nextjs/server";
import { Suspense } from "react";

import { AnalyseForm } from "@/components/dashboard/analyse-form";
import { AnalysisList } from "@/components/dashboard/analysis-list";
import { listAnalyses } from "@/lib/analyses/queries";
import { serverNow } from "@/lib/clock";

/*
  The list is scoped by the database, not by this file. Switching organization
  changes the session token, the token changes what the policy matches, and the
  same query returns the other team's rows.
*/
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Workspace />
    </Suspense>
  );
}

async function Workspace() {
  const [{ orgId, orgRole }, analyses] = await Promise.all([
    auth(),
    listAnalyses(),
  ]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-baseline justify-between gap-4 border-b border-border px-3 py-2">
        <h1 className="text-[13px] font-semibold">Analyses</h1>
        <p className="font-mono text-[11px] text-muted-foreground">
          {orgId ?? "no organization"} · {orgRole ?? "—"}
        </p>
      </header>
      <AnalyseForm />
      {analyses.length === 0 ? (
        <EmptyState />
      ) : (
        <AnalysisList items={analyses} now={serverNow()} />
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 text-center">
      <p className="text-xs">No analyses in this organization yet.</p>
      <p className="text-[11px] text-muted-foreground">
        Paste a public GitHub repository above. An analysis belongs to the whole
        team, so it appears here for everyone.
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-baseline justify-between gap-4 border-b border-border px-3 py-2">
        <h1 className="text-[13px] font-semibold">Analyses</h1>
        <p className="font-mono text-[11px] text-muted-foreground">…</p>
      </header>
      <div className="border-b border-border px-3 py-2">
        <span className="block h-6 w-full rounded-sm bg-surface-muted" />
      </div>
      <div>
        {["a", "b", "c"].map((key) => (
          <div
            key={key}
            className="grid grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)_9rem] gap-x-4 border-b border-border px-3 py-2"
          >
            <span className="h-3 w-2/3 rounded-sm bg-surface-muted" />
            <span className="h-3 w-12 rounded-sm bg-surface-muted" />
            <span className="h-3 w-1/2 rounded-sm bg-surface-muted" />
            <span className="h-3 w-20 rounded-sm bg-surface-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
