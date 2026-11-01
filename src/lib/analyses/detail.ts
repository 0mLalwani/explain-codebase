import type { SourceFile } from "@/lib/graph/fold";
import { readCoverage } from "@/lib/parser/read";
import type { Coverage, EdgeKind, ParsedEdge } from "@/lib/parser/types";
import type { Database, Json } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AnalysisStatus = Database["public"]["Enums"]["analysis_status"];

export type AnalysisSummary = {
  id: string;
  status: AnalysisStatus;
  stage: string | null;
  stageMessage: string | null;
  failureReason: string | null;
  commitSha: string | null;
  framework: string | null;
  coverage: Json | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  project: {
    name: string;
    repoUrl: string;
  };
};

export async function getAnalysis(
  analysisId: string,
): Promise<AnalysisSummary | null> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("analyses")
    .select(
      "id, status, stage, stage_message, failure_reason, commit_sha, framework, coverage, started_at, finished_at, created_at, projects ( name, repo_url )",
    )
    .eq("id", analysisId)
    .maybeSingle();

  if (error) throw new Error(`Could not read the analysis: ${error.message}`);
  if (data === null) return null;

  return {
    id: data.id,
    status: data.status,
    stage: data.stage,
    stageMessage: data.stage_message,
    failureReason: data.failure_reason,
    commitSha: data.commit_sha,
    framework: data.framework,
    coverage: data.coverage,
    startedAt: data.started_at,
    finishedAt: data.finished_at,
    createdAt: data.created_at,
    project: {
      name: data.projects.name,
      repoUrl: data.projects.repo_url,
    },
  };
}

type FileRow = {
  id: string;
  path: string;
  folder: string;
  lines: number;
  fan_in: number;
  fan_out: number;
};

type EdgeRow = {
  from_file_id: string;
  to_file_id: string;
  kind: string;
};

export type AnalysisGraph = {
  files: SourceFile[];
  edges: ParsedEdge[];
  coverage: Coverage;
};

/*
  PostgREST stops at 1000 rows per request, and a real repository has more
  files and edges than that. Paging is the difference between a map of the
  repository and a map of its first thousand rows, so it is not optional.
*/
const PAGE_SIZE = 1000;

function toSourceFile(row: FileRow): SourceFile {
  const slash = row.path.lastIndexOf("/");
  const name = slash === -1 ? row.path : row.path.slice(slash + 1);
  // The parser stores paths and folders; the name and extension are arithmetic
  // over the path, so they are recovered rather than invented.
  const dot = name.lastIndexOf(".");

  return {
    path: row.path,
    folder: row.folder,
    name,
    extension: dot <= 0 ? "" : name.slice(dot),
    lines: row.lines,
    fanIn: row.fan_in,
    fanOut: row.fan_out,
  };
}

function edgeKindOf(value: string): EdgeKind {
  switch (value) {
    case "import":
    case "re-export":
    case "dynamic-import":
      return value;
    default:
      throw new Error(`The database holds an unknown edge kind: "${value}".`);
  }
}

export async function getAnalysisGraph(
  analysis: AnalysisSummary,
): Promise<AnalysisGraph> {
  const supabase = await createSupabaseServerClient();

  const files: FileRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("files")
      .select("id, path, folder, lines, fan_in, fan_out")
      .eq("analysis_id", analysis.id)
      .order("path", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`Could not read the files: ${error.message}`);
    if (data === null) {
      throw new Error("Could not read the files: the database returned no rows.");
    }

    files.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  const edges: EdgeRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("edges")
      .select("from_file_id, to_file_id, kind")
      .eq("analysis_id", analysis.id)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`Could not read the edges: ${error.message}`);
    if (data === null) {
      throw new Error("Could not read the edges: the database returned no rows.");
    }

    edges.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  if (analysis.coverage === null) {
    throw new Error("This analysis has no coverage report, so it cannot be drawn.");
  }

  const coverage = readCoverage(analysis.coverage, files.length);
  const pathById = new Map(files.map((file) => [file.id, file.path]));

  const parsedEdges: ParsedEdge[] = edges.map((edge) => {
    const from = pathById.get(edge.from_file_id);
    const to = pathById.get(edge.to_file_id);

    if (from === undefined || to === undefined) {
      throw new Error(
        `Edge ${edge.from_file_id} -> ${edge.to_file_id} does not start and end in a stored file.`,
      );
    }

    return { from, to, kind: edgeKindOf(edge.kind) };
  });

  return {
    files: files.map(toSourceFile),
    edges: parsedEdges,
    coverage,
  };
}
