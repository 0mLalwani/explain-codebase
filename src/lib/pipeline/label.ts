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
const MAX_LINES = 80;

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

function excerpt(text: string): string {
  const lines = text.split("\n");
  if (lines.length <= MAX_LINES) return text;

  return `${lines.slice(0, MAX_LINES).join("\n")}\n… (${
    lines.length - MAX_LINES
  } more lines)`;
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
        ? `labelling stopped after ${outcome.batches} batches: ${shorten(outcome.stoppedBy)}`
        : outcome.failedBatches === 0
          ? null
          : `${outcome.failedBatches} of ${outcome.batches} labelling batches failed`,
  };
}
