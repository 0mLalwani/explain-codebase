import type { SupabaseClient } from "@supabase/supabase-js";

import type { ParseResult } from "@/lib/parser/types";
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
} | null> {
  const { data, error } = await client
    .from("analyses")
    .select("id, status")
    .eq("project_id", projectId)
    .maybeSingle();

  if (error) throw new Error(`Could not read the analysis: ${error.message}`);

  return data;
}

async function resetAnalysis(
  client: Client,
  analysisId: string,
): Promise<void> {
  // Files cascade to edges, routes, roles, explanations and insights, so a
  // failed run leaves nothing behind for the retry to trip over.
  const { error: filesError } = await client
    .from("files")
    .delete()
    .eq("analysis_id", analysisId);

  if (filesError) {
    throw new Error(
      `Could not clear the previous analysis: ${filesError.message}`,
    );
  }

  const { error } = await client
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
    .eq("id", analysisId);

  if (error) throw new Error(`Could not restart the analysis: ${error.message}`);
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
      // A live run is never replaced: the second paste follows it instead.
      if (existing.status === "parsing") {
        return { ...existing, run: false };
      }

      // Re-running is a deliberate act from the analysis, not a second paste.
      if (existing.status === "ready" && !options.rerun) {
        return { ...existing, run: false };
      }

      await resetAnalysis(client, existing.id);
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
  analysisId: string,
  stage: PipelineStage,
  message: string,
): Promise<void> {
  const { error } = await client
    .from("analyses")
    .update({ stage, stage_message: message })
    .eq("id", analysisId);

  if (error) {
    throw new Error(`Could not record stage "${stage}": ${error.message}`);
  }
}

export async function recordCommit(
  client: Client,
  analysisId: string,
  commitSha: string,
): Promise<void> {
  const { error } = await client
    .from("analyses")
    .update({ commit_sha: commitSha })
    .eq("id", analysisId);

  if (error) throw new Error(`Could not record the commit: ${error.message}`);
}

export async function discardStoredRows(
  client: Client,
  analysisId: string,
): Promise<void> {
  const { error } = await client
    .from("files")
    .delete()
    .eq("analysis_id", analysisId);

  if (error) throw new Error(`Could not clear stored files: ${error.message}`);
}

export async function storeParseResult(
  client: Client,
  options: {
    analysisId: string;
    organizationId: string;
    result: ParseResult;
  },
): Promise<void> {
  const { analysisId, organizationId, result } = options;

  await discardStoredRows(client, analysisId);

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

  const { error } = await client
    .from("analyses")
    .update({
      status: "ready",
      stage: "store",
      stage_message: `Stored ${result.files.length} files and ${result.edges.length} edges`,
      framework: result.repo.framework,
      coverage: coverageJson(result),
      failure_reason: null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", analysisId);

  if (error) throw new Error(`Could not finish the analysis: ${error.message}`);
}

export async function markFailed(
  client: Client,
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
    .eq("id", analysisId);

  if (error) throw new Error(`Could not record the failure: ${error.message}`);
}
