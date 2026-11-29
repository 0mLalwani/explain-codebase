import { AI_ROLE_CATEGORIES, type AiRole } from "@/lib/roles/taxonomy";

/*
  Prompt text is code: the cache key includes its version, so editing this file
  without bumping PROMPT_VERSION serves answers written by the old prompt.
*/

export const PROMPT_VERSION = "explain-v1";

/*
  The allowed answers are exactly the rail's classifier categories, so a role
  the model can say is a role the rail can show. Structural roles are absent by
  construction: they decide routes and entry points, and convention owns them.
*/
export const AI_ROLES: readonly AiRole[] = AI_ROLE_CATEGORIES.map(
  (entry) => entry.id,
);

export type { AiRole };

export type PromptMessage = {
  role: "system" | "user";
  content: string;
};

export type NeighbourContent = {
  path: string;
  /** Null when the file could not be read; the model is told not to guess. */
  content: string | null;
};

const FORMAT_RULES = `Formatting: use only three things — **bold**, \`inline code\`, and "- " bullets. Never use headings, numbered lists, tables, links, or any other markdown. Write every file path in full, repository-relative, exactly as it appears below, for example src/lib/parser/read.ts.`;

const SHARED_RULES = `You explain one part of a repository to a developer who can read code but cannot see its shape.

Hard rules:
- You may not decide that two files are connected. Only mention a relationship that is one of the edges given below.
- Every file path you name must be exactly one of the paths given below. Never invent, shorten or rename a path.
- If a file's content is marked unavailable, do not describe what is in it.
- Do not grade the code. No scores, ratings, severity or "issues found".
- ${FORMAT_RULES}`;

function block(path: string, content: string | null): string {
  const body =
    content === null
      ? "[content unavailable — do not describe what is in this file]"
      : content;

  return `----- BEGIN ${path} -----\n${body}\n----- END ${path} -----`;
}

function neighbourList(
  title: string,
  entries: readonly NeighbourContent[],
): string {
  if (entries.length === 0) return `${title}\nNone.`;

  return `${title}\n${entries.map((entry) => block(entry.path, entry.content)).join("\n\n")}`;
}

export function buildFileExplanationMessages(input: {
  path: string;
  content: string;
  imports: readonly NeighbourContent[];
  importers: readonly NeighbourContent[];
}): PromptMessage[] {
  const user = `Explain this file: what it does, and how it sits among its actual neighbours.

The file is ${input.path}.

${block(input.path, input.content)}

${neighbourList("Files this file imports:", input.imports)}

${neighbourList("Files that import this file:", input.importers)}

Write 2 to 4 short paragraphs. Mention the neighbours that matter and why. Do not summarise every neighbour one by one.`;

  return [
    { role: "system", content: SHARED_RULES },
    { role: "user", content: user },
  ];
}

export type FolderFileFact = {
  path: string;
  lines: number;
  fanIn: number;
  fanOut: number;
  externalFanIn: number;
  externalFanOut: number;
  role: string | null;
};

export function buildFolderExplanationMessages(input: {
  id: string;
  files: readonly FolderFileFact[];
  incoming: readonly { path: string; edges: number }[];
  outgoing: readonly { path: string; edges: number }[];
  fanIn: number;
  fanOut: number;
}): PromptMessage[] {
  const files = input.files
    .map(
      (file) =>
        `${file.path} — ${file.lines} lines, fan-in ${file.fanIn}, fan-out ${file.fanOut}, ${file.externalFanIn} imports in from outside, ${file.externalFanOut} imports out, role ${file.role ?? "unidentified"}`,
    )
    .join("\n");

  const incoming =
    input.incoming.length === 0
      ? "None."
      : input.incoming
          .map((entry) => `${entry.path} — ${entry.edges} edges into this folder`)
          .join("\n");

  const outgoing =
    input.outgoing.length === 0
      ? "None."
      : input.outgoing
          .map((entry) => `${entry.path} — ${entry.edges} edges out of this folder`)
          .join("\n");

  const user = `Explain this folder: what is in it, and why so much points at it.

Folder: ${input.id === "." ? "repository root" : input.id}
Files: ${input.files.length}
Edges crossing into this folder: ${input.fanIn}
Edges crossing out of this folder: ${input.fanOut}

Files in this folder:
${files}

Files outside this folder that import into it:
${incoming}

Files outside this folder that this folder imports:
${outgoing}

This is a question about the folder as a whole, not a summary of one file in it. Say what the folder is for and which files or folders outside depend on it. Write 2 to 4 short paragraphs.`;

  return [
    { role: "system", content: SHARED_RULES },
    { role: "user", content: user },
  ];
}

const CLASSIFY_SYSTEM = `You assign one role to a source file. Answer with JSON only, no prose and no markdown fences.

Allowed roles: ${AI_ROLES.join(", ")}.

Never answer page, route, controller, api, layout, action, middleware, entity, module, test, or any word not in the allowed list. Those are decided by convention, not by you. If nothing fits, answer "none".`;

export function buildClassificationMessages(
  files: readonly { path: string; content: string }[],
): PromptMessage[] {
  const blocks = files
    .map((file) => block(file.path, file.content))
    .join("\n\n");

  const user = `Label each file below with one allowed role.

${blocks}

Return exactly this shape, with one entry for every path above:
{"labels":[{"path":"src/lib/example.ts","role":"util"}]}`;

  return [
    { role: "system", content: CLASSIFY_SYSTEM },
    { role: "user", content: user },
  ];
}
