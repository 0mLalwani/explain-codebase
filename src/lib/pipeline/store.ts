import type { SupabaseClient } from "@supabase/supabase-js";

import { isStale } from "@/lib/analyses/stale";
import type { ParsedRole, ParseResult } from "@/lib/parser/types";
import type { Database, Json } from "@/lib/supabase/database.types";

import type { RepositoryRef } from "./github";
import type { PipelineStage } from "./types";

export type Client = SupabaseClient<Database>;

const INSERT_CHUNK = 500;

export type AnalysisSlot = {
  id: string;
  status: Database["public"]["Enums"]["analysis_status"];
  /** True when the caller should parse; false when the analysis is already running or done. */
  run: boolean;
};

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

function coverageJson(result: ParseResult): Json {
  // The coverage report is JSON by construction. This is the one boundary
  // where it crosses into the database's Json type.
  return JSON.parse(JSON.stringify(result.coverage)) as Json;
}

export async function ensureProject(
  client: Client,
  organizationId: string,
  ref: RepositoryRef,
): Promise<string> {
  const { data, error } = await client
    .from("projects")
    .upsert(
      {
        organization_id: organizationId,
        name: ref.name,
        repo_url: ref.url,
      },
      { onConflict: "organization_id,repo_url" },
    )
    .select("id")
    .single();

  if (error) {
    if (error.code === "23503") {
      throw new Error(
        `Organization ${organizationId} is not in the database. Add it to public.organizations first.`,
      );
    }
    throw new Error(`Could not record the project: ${error.message}`);
  }

  return data.id;
}

async function findAnalysis(
  client: Client,
  projectId: string,
): Promise<{
  id: string;
  status: Database["public"]["Enums"]["analysis_status"];
  startedAt: string | null;
} | null> {
  const { data, error } = await client
    .from("analyses")
    .select("id, status, started_at")
    .eq("project_id", projectId)
    .maybeSingle();

  if (error) throw new Error(`Could not read the analysis: ${error.message}`);
  if (data === null) return null;

  return { id: data.id, status: data.status, startedAt: data.started_at };
}

/*
  The row is claimed before anything is cleared. Two reruns can arrive together,
  and the update only matches while the row still looks the way it was read, so
  the loser stops instead of deleting the winner's files.
*/
async function resetAnalysis(
  client: Client,
  organizationId: string,
  existing: {
    id: string;
    status: Database["public"]["Enums"]["analysis_status"];
    startedAt: string | null;
  },
): Promise<boolean> {
  const claim = client
    .from("analyses")
    .update({
      status: "parsing",
      stage: "fetch",
      stage_message: "Resolving repository",
      commit_sha: null,
      failure_reason: null,
      coverage: null,
      framework: null,
      started_at: new Date().toISOString(),
      finished_at: null,
    })
    .eq("id", existing.id)
    .eq("organization_id", organizationId)
    .eq("status", existing.status);

  const { data, error } = await (
    existing.startedAt === null
      ? claim.is("started_at", null)
      : claim.eq("started_at", existing.startedAt)
  )
    .select("id")
    .maybeSingle();

  if (error) throw new Error(`Could not restart the analysis: ${error.message}`);
  if (data === null) return false;

  // Files cascade to edges, routes, roles, explanations and insights, so a
  // failed run leaves nothing behind for the retry to trip over.
  const { error: filesError } = await client
    .from("files")
    .delete()
    .eq("analysis_id", existing.id)
    .eq("organization_id", organizationId);

  if (filesError) {
    throw new Error(
      `Could not clear the previous analysis: ${filesError.message}`,
    );
  }

  return true;
}

export async function ensureAnalysis(
  client: Client,
  projectId: string,
  organizationId: string,
  options: { rerun: boolean },
): Promise<AnalysisSlot> {
  /*
    Two pastes can race between the read and the insert. The unique key on
    project_id makes one of them lose; the loser reads the winner on the second
    pass instead of creating a second analysis.
  */
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const existing = await findAnalysis(client, projectId);

    if (existing) {
      /*
        A live run is never replaced: the second paste follows it instead. A
        stale one is not live. Nothing here has a timeout, so "parsing" past the
        stale window means the process died, and the re-run button has to be
        able to take that row back.
      */
      const stale = isStale(existing.status, existing.startedAt, Date.now());

      if (existing.status === "parsing" && !(options.rerun && stale)) {
        return { id: existing.id, status: "parsing", run: false };
      }

      // Re-running is a deliberate act from the analysis, not a second paste.
      if (existing.status === "ready" && !options.rerun) {
        return { id: existing.id, status: "ready", run: false };
      }

      const claimed = await resetAnalysis(client, organizationId, existing);
      if (!claimed) return { id: existing.id, status: "parsing", run: false };

      return { id: existing.id, status: "parsing", run: true };
    }

    const { data, error } = await client
      .from("analyses")
      .insert({
        project_id: projectId,
        organization_id: organizationId,
        status: "parsing",
        stage: "fetch",
        stage_message: "Resolving repository",
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (!error) {
      return { id: data.id, status: "parsing", run: true };
    }

    if (error.code !== "23505") {
      throw new Error(`Could not create the analysis: ${error.message}`);
    }
  }

  throw new Error("Could not create or find the analysis for this repository.");
}

export async function advanceStage(
  client: Client,
  organizationId: string,
  analysisId: string,
  stage: PipelineStage,
  message: string,
): Promise<void> {
  const { error } = await client
    .from("analyses")
    .update({ stage, stage_message: message })
    .eq("id", analysisId)
    .eq("organization_id", organizationId);

  if (error) {
    throw new Error(`Could not record stage "${stage}": ${error.message}`);
  }
}

export async function recordCommit(
  client: Client,
  organizationId: string,
  analysisId: string,
  commitSha: string,
): Promise<void> {
  const { error } = await client
    .from("analyses")
    .update({ commit_sha: commitSha })
    .eq("id", analysisId)
    .eq("organization_id", organizationId);

  if (error) throw new Error(`Could not record the commit: ${error.message}`);
}

export async function discardStoredRows(
  client: Client,
  organizationId: string,
  analysisId: string,
): Promise<void> {
  const { error } = await client
    .from("files")
    .delete()
    .eq("analysis_id", analysisId)
    .eq("organization_id", organizationId);

  if (error) throw new Error(`Could not clear stored files: ${error.message}`);

  /*
    File explanations cascade with their file row. Folder explanations have no
    file to cascade from, so a re-run has to clear them explicitly or the new
    analysis would serve a paragraph about the old tree.
  */
  const { error: explanationError } = await client
    .from("explanations")
    .delete()
    .eq("analysis_id", analysisId)
    .eq("organization_id", organizationId);

  if (explanationError) {
    throw new Error(
      `Could not clear stored explanations: ${explanationError.message}`,
    );
  }
}

export async function storeParseResult(
  client: Client,
  options: {
    analysisId: string;
    organizationId: string;
    result: ParseResult;
    /** Roles the classifier assigned to files no adapter named. */
    aiRoles?: readonly ParsedRole[];
    /** Appended to the final stage message, e.g. how labelling went. */
    note?: string;
  },
): Promise<void> {
  const { analysisId, organizationId, result } = options;

  await discardStoredRows(client, organizationId, analysisId);

  const fileRows: Database["public"]["Tables"]["files"]["Insert"][] =
    result.files.map((file) => ({
      analysis_id: analysisId,
      organization_id: organizationId,
      path: file.path,
      folder: file.folder,
      lines: file.lines,
      content_hash: file.hash,
      fan_in: file.fanIn,
      fan_out: file.fanOut,
    }));

  const storedFiles: { id: string; path: string }[] = [];

  for (const part of chunk(fileRows, INSERT_CHUNK)) {
    const { data, error } = await client
      .from("files")
      .insert(part)
      .select("id, path");

    if (error) throw new Error(`Could not store files: ${error.message}`);
    if (!data) {
      throw new Error("Could not store files: the database returned no rows.");
    }

    storedFiles.push(...data);
  }

  const fileIdByPath = new Map(storedFiles.map((file) => [file.path, file.id]));

  if (fileIdByPath.size !== result.files.length) {
    throw new Error(
      `Stored ${fileIdByPath.size} of ${result.files.length} files.`,
    );
  }

  const edgeRows: Database["public"]["Tables"]["edges"]["Insert"][] =
    result.edges.map((edge) => {
      const fromFileId = fileIdByPath.get(edge.from);
      const toFileId = fileIdByPath.get(edge.to);

      if (!fromFileId || !toFileId) {
        throw new Error(
          `Edge ${edge.from} -> ${edge.to} does not start and end in a stored file.`,
        );
      }

      return {
        analysis_id: analysisId,
        organization_id: organizationId,
        from_file_id: fromFileId,
        to_file_id: toFileId,
        kind: edge.kind,
      };
    });

  for (const part of chunk(edgeRows, INSERT_CHUNK)) {
    const { error } = await client.from("edges").insert(part);
    if (error) throw new Error(`Could not store edges: ${error.message}`);
  }

  const adapterPaths = new Set(result.roles.map((assignment) => assignment.path));
  for (const assignment of options.aiRoles ?? []) {
    if (adapterPaths.has(assignment.path)) {
      throw new Error(
        `The classifier labelled ${assignment.path}, which an adapter already named.`,
      );
    }
  }

  const roleRows: Database["public"]["Tables"]["file_roles"]["Insert"][] = [
    ...result.roles.map((assignment) => {
      const fileId = fileIdByPath.get(assignment.path);
      if (!fileId) {
        throw new Error(
          `Role "${assignment.role}" names ${assignment.path}, which was not stored.`,
        );
      }

      return {
        analysis_id: analysisId,
        organization_id: organizationId,
        file_id: fileId,
        role: assignment.role,
        source: "adapter",
      };
    }),
    ...(options.aiRoles ?? []).map((assignment) => {
      const fileId = fileIdByPath.get(assignment.path);
      if (!fileId) {
        throw new Error(
          `The classifier labelled ${assignment.path}, which was not stored.`,
        );
      }

      return {
        analysis_id: analysisId,
        organization_id: organizationId,
        file_id: fileId,
        role: assignment.role,
        source: "ai",
      };
    }),
  ];

  for (const part of chunk(roleRows, INSERT_CHUNK)) {
    const { error } = await client.from("file_roles").insert(part);
    if (error) throw new Error(`Could not store roles: ${error.message}`);
  }

  const routeRows: Database["public"]["Tables"]["routes"]["Insert"][] =
    result.routes.map((route) => {
      const fileId = fileIdByPath.get(route.path);
      if (!fileId) {
        throw new Error(
          `Route ${route.method} ${route.pattern} names ${route.path}, which was not stored.`,
        );
      }

      return {
        analysis_id: analysisId,
        organization_id: organizationId,
        file_id: fileId,
        method: route.method,
        path: route.pattern,
      };
    });

  for (const part of chunk(routeRows, INSERT_CHUNK)) {
    const { error } = await client.from("routes").insert(part);
    if (error) throw new Error(`Could not store routes: ${error.message}`);
  }

  const { error } = await client
    .from("analyses")
    .update({
      status: "ready",
      stage: "store",
      stage_message: `Stored ${result.files.length} files, ${result.edges.length} edges and ${result.routes.length} routes${options.note ?? ""}`,
      framework: result.repo.framework,
      coverage: coverageJson(result),
      failure_reason: null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", analysisId)
    .eq("organization_id", organizationId);

  if (error) throw new Error(`Could not finish the analysis: ${error.message}`);
}

export async function markFailed(
  client: Client,
  organizationId: string,
  analysisId: string,
  stage: PipelineStage,
  reason: string,
): Promise<void> {
  const { error } = await client
    .from("analyses")
    .update({
      status: "failed",
      stage,
      stage_message: null,
      failure_reason: reason,
      finished_at: new Date().toISOString(),
    })
    .eq("id", analysisId)
    .eq("organization_id", organizationId);

  if (error) throw new Error(`Could not record the failure: ${error.message}`);
}
