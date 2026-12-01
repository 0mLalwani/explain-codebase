import { messageOf } from "@/lib/pipeline/errors";

import { AI_MODEL, aiClient } from "./client";
import {
  AI_ROLES,
  buildClassificationMessages,
  type AiRole,
} from "./prompts";

/*
  A batch is measured in characters, not files. Ten files is nothing for a
  repository of small modules and half a megabyte for one holding a bundled or
  generated file, and the model's context is the limit that actually bites: a
  batch over it fails whole, so ten files lose their role to one oversized
  neighbour. An oversized single file still goes alone, which is the floor.
*/
const BATCH_CHARS = 24_000;

/* The delimiters around a block: both carry the path, plus the blank line. */
const FRAME_CHARS = 160;

/* Room for one short JSON entry per file, not room for a ramble. */
const TOKENS_PER_FILE = 100;
const TOKENS_OVERHEAD = 300;

export type ClassifiedRole = {
  path: string;
  role: AiRole;
};

export type ClassificationOutcome = {
  roles: ClassifiedRole[];
  /** Model calls made, including the halves of a batch that failed and split. */
  calls: number;
  /** Files that came back without a usable role. */
  failedFiles: number;
  /**
   * Why the loop stopped before every file was sent. Null means it ran to the
   * end. An exhausted key is the common cause, and trying the remaining files
   * would only spend hours proving the same thing.
   */
  stoppedBy: string | null;
};

type Input = { path: string; content: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonObject(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("The model did not return a JSON object.");
  }

  return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
}

/*
  A 401, 402, 403 or 429 is about the account, not the batch: every remaining
  call would fail the same way, and the SDK's own retries make that slow. Any
  other error is about one batch and the loop carries on.
*/
function isAccountLevel(error: unknown): boolean {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : null;

  if (typeof status === "number") {
    if (status === 401 || status === 402 || status === 403 || status === 429) {
      return true;
    }
  }

  const message = messageOf(error).toLowerCase();
  return (
    message.includes("quota") ||
    message.includes("credit") ||
    message.includes("rate limit")
  );
}

/*
  Validation is set membership, not trust. A role the classifier was forbidden
  to answer is dropped, and a path it was not given is dropped. The caller sees
  exactly which files got a role; the rest stay unidentified and counted.
*/
function parseLabels(
  text: string,
  expectedPaths: ReadonlySet<string>,
): ClassifiedRole[] {
  const value = parseJsonObject(text);
  if (!isRecord(value) || !Array.isArray(value.labels)) {
    throw new Error("The model did not return a labels array.");
  }

  const seen = new Set<string>();
  const roles: ClassifiedRole[] = [];

  for (const item of value.labels) {
    if (!isRecord(item)) continue;

    const path = item.path;
    const role = item.role;

    if (typeof path !== "string" || typeof role !== "string") continue;
    if (!expectedPaths.has(path) || seen.has(path)) continue;
    if (!(AI_ROLES as readonly string[]).includes(role)) continue;

    seen.add(path);
    roles.push({ path, role: role as AiRole });
  }

  return roles;
}

/* Packing is greedy and in order: no file is reordered or dropped. */
function batchesOf(files: readonly Input[]): Input[][] {
  const batches: Input[][] = [];
  let current: Input[] = [];
  let chars = 0;

  for (const file of files) {
    const weight = file.path.length + file.content.length + FRAME_CHARS;

    if (current.length > 0 && chars + weight > BATCH_CHARS) {
      batches.push(current);
      current = [];
      chars = 0;
    }

    current.push(file);
    chars += weight;
  }

  if (current.length > 0) batches.push(current);
  return batches;
}

export async function classifyFiles(
  files: readonly Input[],
): Promise<ClassificationOutcome> {
  const roles: ClassifiedRole[] = [];
  let calls = 0;
  let failedFiles = 0;
  let stoppedBy: string | null = null;

  const attempt = async (batch: readonly Input[]): Promise<void> => {
    calls += 1;

    const response = await aiClient().chat.completions.create({
      model: AI_MODEL,
      messages: buildClassificationMessages(batch),
      temperature: 0,
      max_tokens: TOKENS_PER_FILE * batch.length + TOKENS_OVERHEAD,
    });

    const choice = response.choices[0];

    // A cut-off answer is not a wrong answer to retry as-is; it is the signal
    // that this batch was too big.
    if (choice?.finish_reason === "length") {
      throw new Error("The answer was cut off before it was complete.");
    }

    const content = choice?.message?.content;
    if (typeof content !== "string") {
      throw new Error("The model returned no content.");
    }

    roles.push(
      ...parseLabels(
        content,
        new Set(batch.map((file) => file.path)),
      ),
    );
  };

  /*
    A failed batch is asked again in halves, down to a single file. Both ways a
    batch fails — too much input, or an answer that is not JSON — get smaller
    under splitting, so one bad answer costs one file rather than ten. A single
    file that still fails stays unidentified and is counted.
  */
  const label = async (batch: readonly Input[]): Promise<void> => {
    if (stoppedBy !== null || batch.length === 0) return;

    try {
      await attempt(batch);
    } catch (error) {
      const reason = messageOf(error);

      if (isAccountLevel(error)) {
        stoppedBy = reason;
        return;
      }

      if (batch.length > 1) {
        const middle = Math.ceil(batch.length / 2);
        await label(batch.slice(0, middle));
        await label(batch.slice(middle));
        return;
      }

      failedFiles += 1;
      console.error(`Could not label ${batch[0].path}: ${reason}`);
    }
  };

  // Sequential on purpose: a failed batch costs a handful of calls, not a burst.
  for (const batch of batchesOf(files)) {
    await label(batch);
  }

  return { roles, calls, failedFiles, stoppedBy };
}
