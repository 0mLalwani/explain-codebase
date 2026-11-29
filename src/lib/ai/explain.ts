import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { AI_MODEL, aiClient } from "./client";
import { PROMPT_VERSION, type PromptMessage } from "./prompts";

type Client = SupabaseClient<Database>;

export type ExplainRequest = {
  client: Client;
  analysisId: string;
  organizationId: string;
  /** Exactly one of these is set. */
  fileId: string | null;
  folderPath: string | null;
  contentHash: string;
  /** Built only on a cache miss, so a cache hit never fetches file contents. */
  buildMessages: () => Promise<PromptMessage[]>;
  /** False when the snapshot is known to be behind the repository. */
  allowModel: boolean;
};

export type ExplainResult = {
  body: string | null;
  cached: boolean;
};

function cacheQuery(request: ExplainRequest) {
  let query = request.client
    .from("explanations")
    .select("body")
    .eq("analysis_id", request.analysisId)
    .eq("content_hash", request.contentHash)
    .eq("prompt_version", PROMPT_VERSION)
    .eq("model", AI_MODEL);

  query =
    request.fileId === null
      ? query.is("file_id", null).eq("folder_path", request.folderPath ?? "")
      : query.eq("file_id", request.fileId);

  return query;
}

async function readCached(request: ExplainRequest): Promise<string | null> {
  const { data, error } = await cacheQuery(request).maybeSingle();

  if (error) {
    throw new Error(`Could not read the explanation cache: ${error.message}`);
  }

  return data?.body ?? null;
}

async function complete(messages: readonly PromptMessage[]): Promise<string> {
  const response = await aiClient().chat.completions.create({
    model: AI_MODEL,
    messages: [...messages],
    temperature: 0.2,
  });

  const content = response.choices[0]?.message?.content;
  if (typeof content !== "string" || content.trim() === "") {
    throw new Error("The model returned an empty explanation.");
  }

  return content.trim();
}

/*
  One function owns the cache: read it, then ask the model only if the read
  missed. The prompt is built after the read, so a second click costs one
  database lookup rather than re-fetching every neighbour from GitHub.

  The key is the analysed content hash, not the current one. A file that changed
  after the analysis still gets its old explanation, with a stale warning in the
  pane; that is different from silently describing the new file with the old
  paragraph.
*/
export async function explain(request: ExplainRequest): Promise<ExplainResult> {
  if (request.fileId === null && request.folderPath === null) {
    throw new Error("An explanation needs a file or a folder.");
  }
  if (request.fileId !== null && request.folderPath !== null) {
    throw new Error("An explanation cannot be for a file and a folder at once.");
  }

  const cached = await readCached(request);
  if (cached !== null) return { body: cached, cached: true };
  if (!request.allowModel) return { body: null, cached: false };

  const messages = await request.buildMessages();
  const body = await complete(messages);

  const { error } = await request.client.from("explanations").insert({
    analysis_id: request.analysisId,
    organization_id: request.organizationId,
    file_id: request.fileId,
    folder_path: request.folderPath,
    content_hash: request.contentHash,
    prompt_version: PROMPT_VERSION,
    model: AI_MODEL,
    body,
  });

  if (error) {
    // Two Explain clicks can race between the read and the insert. The unique
    // key makes one lose; the loser serves the winner rather than a second call.
    if (error.code === "23505") {
      const raced = await readCached(request);
      if (raced !== null) return { body: raced, cached: true };
    }

    throw new Error(`Could not store the explanation: ${error.message}`);
  }

  return { body, cached: false };
}
