"use server";

import { auth } from "@clerk/nextjs/server";

import {
  getAnalysis,
  getAnalysisGraph,
  type AnalysisGraph,
  type AnalysisSummary,
} from "@/lib/analyses/detail";
import { folderHash } from "@/lib/explain/hash";
import {
  fileNeighbourPaths,
  folderNeighbourPaths,
  type ExplanationTarget,
} from "@/lib/explain/targets";
import { foldModules } from "@/lib/graph/fold";
import { messageOf } from "@/lib/pipeline/errors";
import {
  fetchFileAtCommit,
  fetchHeadCommitSha,
  parseRepositoryUrl,
  type FetchedFile,
  type RepositoryRef,
} from "@/lib/pipeline/github";
import { roleLabel } from "@/lib/roles/taxonomy";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { AI_MODEL } from "./client";
import { explain } from "./explain";
import {
  buildFileExplanationMessages,
  buildFolderExplanationMessages,
  PROMPT_VERSION,
  type NeighbourContent,
  type PromptMessage,
} from "./prompts";
import type { ExplanationView, LoadedExplanation, StaleInfo } from "./types";

const MAX_FILE_CHARS = 24_000;
const MAX_TOTAL_CHARS = 160_000;
const FETCH_CONCURRENCY = 5;

function capContent(text: string): string {
  if (text.length <= MAX_FILE_CHARS) return text;

  return `${text.slice(0, MAX_FILE_CHARS)}\n… (truncated after ${MAX_FILE_CHARS} characters)`;
}

async function fetchFiles(
  ref: RepositoryRef,
  commitSha: string,
  paths: readonly string[],
): Promise<Map<string, FetchedFile | null>> {
  const contents = new Map<string, FetchedFile | null>();

  for (let start = 0; start < paths.length; start += FETCH_CONCURRENCY) {
    const batch = paths.slice(start, start + FETCH_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((path) => fetchFileAtCommit(ref, commitSha, path)),
    );

    results.forEach((result, index) => {
      contents.set(
        batch[index],
        result.status === "fulfilled" ? result.value : null,
      );
    });
  }

  return contents;
}

type TargetPlan = {
  fileId: string | null;
  folderPath: string | null;
  contentHash: string;
  /** The hashes the staleness check re-reads from the repository head. */
  files: readonly { path: string; hash: string }[];
  buildMessages: () => Promise<PromptMessage[]>;
};

function buildPlan(options: {
  analysis: AnalysisSummary;
  graph: AnalysisGraph;
  ref: RepositoryRef;
  target: ExplanationTarget;
  commitSha: string;
}): TargetPlan {
  const { analysis, graph, ref, target, commitSha } = options;

  if (target.kind === "file") {
    const contentHash = graph.contentHashes.get(target.path);
    const fileId = graph.fileIds.get(target.path);

    if (contentHash === undefined || fileId === undefined) {
      throw new Error(`${target.path} is not part of this analysis.`);
    }

    const neighbours = fileNeighbourPaths(graph.edges, target.path);

    return {
      fileId,
      folderPath: null,
      contentHash,
      files: [{ path: target.path, hash: contentHash }],
      buildMessages: async () => {
        const contents = await fetchFiles(ref, commitSha, neighbours.shown);
        const rawTarget = contents.get(target.path)?.text;

        if (rawTarget === null || rawTarget === undefined) {
          throw new Error(
            `Could not read ${target.path} at commit ${commitSha.slice(0, 7)}.`,
          );
        }

        const targetContent = capContent(rawTarget);
        let total = targetContent.length;

        const neighbour = (path: string): NeighbourContent => {
          const raw = contents.get(path) ?? null;
          if (raw === null) return { path, content: null };

          const content = capContent(raw.text);
          if (total + content.length > MAX_TOTAL_CHARS) {
            return { path, content: null };
          }

          total += content.length;
          return { path, content };
        };

        return buildFileExplanationMessages({
          path: target.path,
          content: targetContent,
          imports: neighbours.imports.map(neighbour),
          importers: neighbours.importers.map(neighbour),
        });
      },
    };
  }

  const folded = foldModules(graph.files, graph.edges);
  const neighbours = folderNeighbourPaths(folded, graph.edges, target.id);

  const hashes = neighbours.folder.files.map((file) => {
    const hash = graph.contentHashes.get(file.path);
    if (hash === undefined) {
      throw new Error(`No stored content hash for ${file.path}.`);
    }
    return { path: file.path, hash };
  });

  const roleByPath = new Map(
    graph.roles.map((assignment) => [assignment.path, assignment.role]),
  );
  const framework = analysis.framework ?? "none";

  const files = neighbours.folder.files.map((file) => {
    const role = roleByPath.get(file.path);
    return {
      path: file.path,
      lines: file.lines,
      fanIn: file.fanIn,
      fanOut: file.fanOut,
      externalFanIn: file.externalFanIn,
      externalFanOut: file.externalFanOut,
      role: role === undefined ? null : roleLabel(framework, role),
    };
  });

  return {
    fileId: null,
    folderPath: target.id,
    contentHash: folderHash(hashes),
    files: hashes,
    buildMessages: async () =>
      buildFolderExplanationMessages({
        id: target.id,
        files,
        incoming: neighbours.incoming,
        outgoing: neighbours.outgoing,
        fanIn: neighbours.folder.fanIn,
        fanOut: neighbours.folder.fanOut,
      }),
  };
}

/*
  A folder can hold hundreds of files, and every one of them costs a raw-file
  request. Above the cap the check stops at "the repository moved" and says
  exactly that, rather than claiming the folder is unchanged.
*/
const MAX_STALE_FILES = 50;

async function checkStale(
  ref: RepositoryRef,
  analysedSha: string,
  files: readonly { path: string; hash: string }[],
): Promise<StaleInfo> {
  try {
    const headSha = await fetchHeadCommitSha(ref);
    const repoMoved = headSha !== analysedSha;

    let fileChanged = false;
    if (repoMoved && files.length > 0 && files.length <= MAX_STALE_FILES) {
      const current = await fetchFiles(
        ref,
        headSha,
        files.map((file) => file.path),
      );

      // A file that is gone at head has changed as far as the explanation is
      // concerned; so has one whose bytes differ from the stored hash.
      fileChanged = files.some((file) => {
        const fetched = current.get(file.path);
        return fetched === null || fetched === undefined || fetched.hash !== file.hash;
      });
    }

    return {
      checked: true,
      repoMoved,
      fileChanged,
      headSha,
      analysedSha,
      checkError: null,
    };
  } catch (error) {
    // GitHub being unreachable is not the same as the analysis being current.
    return {
      checked: false,
      repoMoved: false,
      fileChanged: false,
      headSha: null,
      analysedSha,
      checkError: messageOf(error),
    };
  }
}

/*
  The only way a model is asked for an explanation. Everything it is allowed to
  see is assembled here from the stored graph and the exact commit that was
  parsed; the model never reaches the repository itself.
*/
export async function explainTarget(
  analysisId: string,
  target: ExplanationTarget,
): Promise<ExplanationView> {
  try {
    const { orgId } = await auth();
    if (!orgId) {
      return {
        status: "error",
        message: "Choose an organization before asking for an explanation.",
      };
    }

    const analysis = await getAnalysis(analysisId);
    if (analysis === null) {
      return {
        status: "error",
        message: "That analysis is not in this organization.",
      };
    }
    if (analysis.status !== "ready") {
      return { status: "error", message: "The analysis is not ready yet." };
    }
    if (analysis.commitSha === null) {
      return {
        status: "error",
        message: "The analysis has no commit to explain.",
      };
    }

    const commitSha = analysis.commitSha;
    const graph = await getAnalysisGraph(analysis);
    if (graph.files.length === 0) {
      return { status: "error", message: "This analysis has no files." };
    }

    const ref = parseRepositoryUrl(analysis.project.repoUrl);
    const plan = buildPlan({ analysis, graph, ref, target, commitSha });
    const stale = await checkStale(ref, commitSha, plan.files);
    const allowModel = !(stale.checked && stale.fileChanged);

    const client = await createSupabaseServerClient();
    const result = await explain({
      client,
      analysisId,
      organizationId: orgId,
      fileId: plan.fileId,
      folderPath: plan.folderPath,
      contentHash: plan.contentHash,
      buildMessages: plan.buildMessages,
      allowModel,
    });

    if (result.body === null) return { status: "stale", stale };

    return {
      status: "ready",
      body: result.body,
      cached: result.cached,
      stale,
    };
  } catch (error) {
    return { status: "error", message: messageOf(error) };
  }
}

/*
  Loading is separate from explaining on purpose: coming back to a file should
  show what is already cached without a model call and without a second click.
*/
export async function loadExplanation(
  analysisId: string,
  target: ExplanationTarget,
): Promise<LoadedExplanation | null> {
  const client = await createSupabaseServerClient();

  if (target.kind === "file") {
    const { data: file, error: fileError } = await client
      .from("files")
      .select("id, content_hash")
      .eq("analysis_id", analysisId)
      .eq("path", target.path)
      .maybeSingle();

    if (fileError) {
      throw new Error(`Could not read ${target.path}: ${fileError.message}`);
    }
    if (file === null) return null;

    const { data, error } = await client
      .from("explanations")
      .select("body")
      .eq("analysis_id", analysisId)
      .eq("file_id", file.id)
      .eq("content_hash", file.content_hash)
      .eq("prompt_version", PROMPT_VERSION)
      .eq("model", AI_MODEL)
      .maybeSingle();

    if (error) {
      throw new Error(`Could not read the explanation: ${error.message}`);
    }

    return data === null ? null : { body: data.body };
  }

  const analysis = await getAnalysis(analysisId);
  if (analysis === null || analysis.status !== "ready") return null;

  const graph = await getAnalysisGraph(analysis);
  if (graph.files.length === 0) return null;

  const folded = foldModules(graph.files, graph.edges);
  const folder = folded.modules.find((entry) => entry.id === target.id);
  if (!folder) return null;

  const hashes = folder.files.map((file) => {
    const hash = graph.contentHashes.get(file.path);
    if (hash === undefined) {
      throw new Error(`No stored content hash for ${file.path}.`);
    }
    return { path: file.path, hash };
  });

  const { data, error } = await client
    .from("explanations")
    .select("body")
    .eq("analysis_id", analysisId)
    .is("file_id", null)
    .eq("folder_path", target.id)
    .eq("content_hash", folderHash(hashes))
    .eq("prompt_version", PROMPT_VERSION)
    .eq("model", AI_MODEL)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not read the explanation: ${error.message}`);
  }

  return data === null ? null : { body: data.body };
}
