import { messageOf } from "@/lib/pipeline/errors";

import { AI_MODEL, aiClient } from "./client";
import {
  AI_ROLES,
  buildClassificationMessages,
  type AiRole,
} from "./prompts";

const BATCH_SIZE = 10;

export type ClassifiedRole = {
  path: string;
  role: AiRole;
};

export type ClassificationOutcome = {
  roles: ClassifiedRole[];
  batches: number;
  failedBatches: number;
  /**
   * Why the loop stopped before every batch ran. Null means it ran to the end.
   * An exhausted key is the common cause, and trying the remaining batches
   * would only spend hours proving the same thing.
   */
  stoppedBy: string | null;
};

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

export async function classifyFiles(
  files: readonly { path: string; content: string }[],
): Promise<ClassificationOutcome> {
  const roles: ClassifiedRole[] = [];
  let batches = 0;
  let failedBatches = 0;
  let stoppedBy: string | null = null;

  // Sequential on purpose: ten files at a time keeps one bad batch from
  // costing the whole run, and a repository this size is only a few batches.
  for (let start = 0; start < files.length; start += BATCH_SIZE) {
    const batch = files.slice(start, start + BATCH_SIZE);
    batches += 1;

    try {
      const response = await aiClient().chat.completions.create({
        model: AI_MODEL,
        messages: buildClassificationMessages(batch),
        temperature: 0,
      });

      const content = response.choices[0]?.message?.content;
      if (typeof content !== "string") {
        throw new Error("The model returned no content.");
      }

      roles.push(
        ...parseLabels(
          content,
          new Set(batch.map((file) => file.path)),
        ),
      );
    } catch (error) {
      failedBatches += 1;
      const reason = messageOf(error);
      console.error(`Could not label ${batch.length} files: ${reason}`);

      if (isAccountLevel(error)) {
        stoppedBy = reason;
        break;
      }
    }
  }

  return { roles, batches, failedBatches, stoppedBy };
}
