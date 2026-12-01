import { formatBytes } from "@/lib/format";
import { parseRepository } from "@/lib/parser/parse";
import type { ParsedRole } from "@/lib/parser/types";

import { extractRepositoryArchive } from "./archive";
import { messageOf } from "./errors";
import { labelUnidentified } from "./label";
import {
  fetchRepositoryArchive,
  parseRepositoryUrl,
  type RepositoryRef,
} from "./github";
import {
  advanceStage,
  discardStoredRows,
  ensureAnalysis,
  ensureProject,
  markFailed,
  recordCommit,
  storeParseResult,
  type Client,
} from "./store";
import type { PipelineStage } from "./types";

export type PrepareOptions = {
  client: Client;
  organizationId: string;
  repoUrl: string;
  /** A deliberate re-run replaces a finished analysis in place. */
  rerun?: boolean;
};

export type PreparedAnalysis = {
  ref: RepositoryRef;
  projectId: string;
  analysisId: string;
  /** True when the analysis already existed and is not being run again. */
  reused: boolean;
  status: "ready" | "parsing";
};

/*
  Preparing is everything that can fail in front of the user: the URL, the
  project row, and the analysis slot. The caller gets an id it can redirect to
  before a single byte is fetched, which is what lets the progress page open
  while the run is still going.
*/
export async function prepareAnalysis(
  options: PrepareOptions,
): Promise<PreparedAnalysis> {
  const ref = parseRepositoryUrl(options.repoUrl);
  const projectId = await ensureProject(
    options.client,
    options.organizationId,
    ref,
  );
  const slot = await ensureAnalysis(
    options.client,
    projectId,
    options.organizationId,
    { rerun: options.rerun ?? false },
  );

  return {
    ref,
    projectId,
    analysisId: slot.id,
    reused: !slot.run,
    status: slot.status === "parsing" ? "parsing" : "ready",
  };
}

export type RunOptions = {
  client: Client;
  organizationId: string;
  analysisId: string;
  ref: RepositoryRef;
  onStage?: (stage: PipelineStage, message: string) => void;
};

export type RunCounts = {
  files: number;
  edges: number;
};

/*
  The whole run lives in one try/catch. If anything throws, the catch writes the
  stage it died in and the reason, so a row never sits at "parsing" with no
  explanation. There is no queue and no timeout around this: the caller owns
  the process.
*/
export async function runAnalysis(options: RunOptions): Promise<RunCounts> {
  const { analysisId } = options;
  let stage: PipelineStage = "fetch";

  const advance = async (
    next: PipelineStage,
    message: string,
  ): Promise<void> => {
    await advanceStage(
      options.client,
      options.organizationId,
      analysisId,
      next,
      message,
    );
    options.onStage?.(next, message);
  };

  try {
    await advance("fetch", "Resolving repository");
    const archive = await fetchRepositoryArchive(options.ref);
    await recordCommit(
      options.client,
      options.organizationId,
      analysisId,
      archive.commitSha,
    );
    await advance(
      "fetch",
      `Downloaded ${formatBytes(archive.bytes.byteLength)} at ${archive.commitSha.slice(0, 7)}`,
    );

    stage = "select";
    await advance("select", "Extracting archive");
    const extracted = await extractRepositoryArchive(archive.bytes);

    try {
      await advance("select", "Repository ready to parse");

      stage = "parse";
      await advance("parse", "Parsing repository");
      const parsed = parseRepository(extracted.root);
      await advance(
        "parse",
        `Parsed ${parsed.files.length} files and ${parsed.edges.length} edges`,
      );

      stage = "store";

      /*
        Labelling runs after the parser and before the map is marked ready, so
        a file no adapter named already has its role when the repository opens.
        A failed batch leaves those files unidentified and says so; it does not
        fail an analysis whose graph is complete.
      */
      const unidentified = parsed.files.length - parsed.roles.length;
      let aiRoles: ParsedRole[] = [];
      let note = "";

      if (unidentified > 0) {
        await advance(
          "store",
          `Labelling ${unidentified} files no adapter identified`,
        );

        try {
          const labelled = await labelUnidentified(
            extracted.root,
            parsed.files,
            parsed.roles,
          );
          aiRoles = labelled.roles;
          const labelledNote = `; labelled ${aiRoles.length} of ${labelled.considered} unidentified files`;
          note =
            labelled.failed === null
              ? labelledNote
              : `${labelledNote}, ${labelled.failed}`;
        } catch (error) {
          note = `; labelling failed: ${messageOf(error)}`;
        }
      }

      await advance(
        "store",
        `Storing ${parsed.files.length} files and ${parsed.edges.length} edges`,
      );
      await storeParseResult(options.client, {
        analysisId,
        organizationId: options.organizationId,
        result: parsed,
        aiRoles,
        note,
      });

      return { files: parsed.files.length, edges: parsed.edges.length };
    } finally {
      await extracted.cleanup();
    }
  } catch (error) {
    const reason = messageOf(error);

    /*
      Clearing partial rows is best effort; recording the failure is not. If
      the cleanup fails, the row must still leave "parsing", and the leftover
      rows are what the next retry clears.
    */
    let cleanupError: string | null = null;
    try {
      await discardStoredRows(
        options.client,
        options.organizationId,
        analysisId,
      );
    } catch (discardError) {
      cleanupError = messageOf(discardError);
    }

    try {
      await markFailed(
        options.client,
        options.organizationId,
        analysisId,
        stage,
        reason,
      );
    } catch (failureError) {
      throw new Error(
        `Failed at ${stage}: ${reason}. Could not record the failure: ${messageOf(failureError)}`,
      );
    }

    const cleanupNote =
      cleanupError === null
        ? ""
        : ` (could not clear partial rows: ${cleanupError})`;

    throw new Error(`Failed at ${stage}: ${reason}${cleanupNote}`);
  }
}

export type IngestOptions = PrepareOptions & {
  onStage?: (stage: PipelineStage, message: string) => void;
};

export type IngestResult = {
  analysisId: string;
  projectId: string;
  reused: boolean;
  status: "ready" | "parsing";
  files: number;
  edges: number;
};

/** Prepare and run in one call, for the command-line ingest. */
export async function ingestRepository(
  options: IngestOptions,
): Promise<IngestResult> {
  const prepared = await prepareAnalysis(options);

  if (prepared.reused) {
    return {
      analysisId: prepared.analysisId,
      projectId: prepared.projectId,
      reused: true,
      status: prepared.status,
      files: 0,
      edges: 0,
    };
  }

  const counts = await runAnalysis({
    client: options.client,
    organizationId: options.organizationId,
    analysisId: prepared.analysisId,
    ref: prepared.ref,
    onStage: options.onStage,
  });

  return {
    analysisId: prepared.analysisId,
    projectId: prepared.projectId,
    reused: false,
    status: "ready",
    files: counts.files,
    edges: counts.edges,
  };
}
