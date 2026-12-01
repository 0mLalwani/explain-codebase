import { join } from "node:path";

import { aiConfigured } from "@/lib/ai/client";
import { classifyFiles } from "@/lib/ai/classify";
import { readSourceText } from "@/lib/parser/walk";
import type { ParsedFile, ParsedRole } from "@/lib/parser/types";

/*
  Classification is a pipeline step, not a parser one: the parser stays
  standalone and never talks to a model. Only files no adapter named are sent,
  so a convention the adapter already knows is never second-guessed.

  A file is read from the extracted tree and an excerpt is sent. The classifier
  answers with one of a fixed set of non-structural roles; anything else is
  dropped, and the file stays unidentified.
*/
const MAX_CHARS = 3_000;

export type LabelOutcome = {
  roles: ParsedRole[];
  considered: number;
  failed: string | null;
};

/* The stage message is one line in the progress view, so the reason is too. */
function shorten(message: string): string {
  const single = message.replace(/\s+/g, " ").trim();
  return single.length <= 140 ? single : `${single.slice(0, 137)}…`;
}

/*
  Measured in characters, not lines. A bundled or minified file is one line and
  can be megabytes, which is what puts a batch over the model's context and
  loses every file in it. The head of a file is what names imports and exports
  anyway; the rest is rarely a better answer.
*/
function excerpt(text: string): string {
  if (text.length <= MAX_CHARS) return text;

  const cut = text.slice(0, MAX_CHARS);
  const boundary = cut.lastIndexOf("\n");
  const head = boundary > 0 ? cut.slice(0, boundary) : cut;

  return `${head}\n… (${text.length - head.length} more characters)`;
}

export async function labelUnidentified(
  root: string,
  files: readonly ParsedFile[],
  adapterRoles: readonly ParsedRole[],
): Promise<LabelOutcome> {
  const identified = new Set(adapterRoles.map((assignment) => assignment.path));
  const unidentified = files.filter((file) => !identified.has(file.path));

  if (unidentified.length === 0) {
    return { roles: [], considered: 0, failed: null };
  }

  if (!aiConfigured()) {
    return {
      roles: [],
      considered: unidentified.length,
      failed: "OPENROUTER_API_KEY is not set, so no roles were assigned",
    };
  }

  const inputs: { path: string; content: string }[] = [];

  for (const file of unidentified) {
    try {
      const source = readSourceText(join(root, ...file.path.split("/")));
      inputs.push({ path: file.path, content: excerpt(source.text) });
    } catch {
      // The parser read it a moment ago. If it is gone now, it stays
      // unidentified rather than being given a role from its name alone.
    }
  }

  const outcome = await classifyFiles(inputs);

  return {
    roles: outcome.roles.map((entry) => ({
      path: entry.path,
      role: entry.role,
    })),
    considered: unidentified.length,
    failed:
      outcome.stoppedBy !== null
        ? `labelling stopped after ${outcome.calls} calls: ${shorten(outcome.stoppedBy)}`
        : outcome.failedFiles === 0
          ? null
          : `${outcome.failedFiles} files could not be labelled`,
  };
}
