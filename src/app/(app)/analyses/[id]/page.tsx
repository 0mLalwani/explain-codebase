import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AnalysisHeader } from "@/components/explorer/analysis-header";
import { Explorer } from "@/components/explorer/explorer";
import { VoxelLogoLoader } from "@/components/loading/voxel-logo-loader";
import { AnalysisProgress } from "@/components/progress/analysis-progress";
import { getAnalysis, getAnalysisGraph } from "@/lib/analyses/detail";
import { serverNow } from "@/lib/clock";
import { messageOf } from "@/lib/pipeline/errors";

/*
  The tab names the project the reader opened, with the app after it. The
  analysis is read through the same cached call the page uses.
*/
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const analysis = await getAnalysis(id);

  return {
    title:
      analysis === null
        ? "explain-codebase"
        : `${analysis.project.name} | explain-codebase`,
  };
}

/*
  One URL for the whole life of an analysis. While it runs, the page is the
  stage list; the moment it is ready the server renders the map in its place.
  A second tab on the same URL sees the same thing.
*/
export default function AnalysisPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<AnalysisSkeleton />}>
      <Workspace params={params} />
    </Suspense>
  );
}

async function Workspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const analysis = await getAnalysis(id);

  if (analysis === null) notFound();

  if (analysis.status !== "ready") {
    // Keyed on the run and its published state, so a catch-up read that finds
    // a newer stage, a failure or a fresh run remounts instead of inheriting
    // the previous run's state.
    return (
      <AnalysisProgress
        key={`${analysis.startedAt ?? analysis.id}:${analysis.status}:${analysis.stage ?? ""}`}
        analysis={analysis}
        now={serverNow()}
      />
    );
  }

  let graph;
  try {
    graph = await getAnalysisGraph(analysis);
  } catch (error) {
    return <AnalysisProblem message={messageOf(error)} />;
  }

  // A repository with no TypeScript or JavaScript in it parses to nothing.
  // That is a real answer, and an empty canvas would read like a bug.
  if (graph.files.length === 0) {
    return (
      <AnalysisProblem message="No TypeScript or JavaScript source files were parsed." />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AnalysisHeader
        analysis={analysis}
        files={graph.files.length}
        edges={graph.edges.length}
      />
      <Explorer
        analysisId={analysis.id}
        repoName={analysis.project.name}
        framework={analysis.framework ?? "none"}
        files={graph.files}
        edges={graph.edges}
        roles={graph.roles}
        routes={graph.routes}
        coverage={graph.coverage}
      />
    </div>
  );
}

function AnalysisProblem({ message }: { message: string }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 text-center">
      <p className="max-w-lg text-xs">
        This analysis could not be drawn: {message}
      </p>
    </div>
  );
}

function AnalysisSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="h-3 w-48 rounded-sm bg-surface-muted" />
        <span className="h-3 w-24 rounded-sm bg-surface-muted" />
      </div>
      <div className="flex min-h-0 flex-1">
        <VoxelLogoLoader label="Loading dependency map…" compact />
      </div>
    </div>
  );
}
