import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import { toRepositoryPath } from "./paths";
import type { IgnoredDirectory, SkippedFile } from "./types";

/*
  Selection is structural: whole directories, all of them, minus directories
  that aren't this repository's own source. There is deliberately no cap and no
  ranking by size; keeping a file and dropping the leaf it imports produces
  edges to nodes that don't exist.

  .gitignore is deliberately not read. What's on disk is what gets parsed, so a
  directory that isn't a git checkout behaves the same as one that is. The cost
  is visible rather than silent: anything ignored by git and present on disk
  still appears, and it appears in the numbers.
*/
const IGNORED_DIRECTORIES: Readonly<Record<string, string>> = {
  node_modules: "dependency install",
  ".git": "version control metadata",
  ".next": "build output",
  ".turbo": "build cache",
  ".vercel": "deploy metadata",
  dist: "build output",
  build: "build output",
  out: "build output",
  coverage: "test coverage output",
  ".agents": "skills folder",
};

const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

export type WalkedFile = {
  absolutePath: string;
  path: string;
};

export type Walk = {
  sourceFiles: WalkedFile[];
  /** Everything seen and not selected, with why. */
  skipped: SkippedFile[];
  ignoredDirectories: IgnoredDirectory[];
};

export type SourceText = {
  text: string;
  bytes: number;
  lines: number;
  hash: string;
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot);
}

function isDeclarationFile(name: string): boolean {
  return /\.d\.(ts|mts|cts)$/.test(name);
}

function countLines(text: string): number {
  if (text === "") return 0;
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) lines += 1;
  }
  // A trailing newline terminates the last line rather than starting a new one.
  return text.endsWith("\n") ? lines - 1 : lines;
}

export function readSourceText(absolutePath: string): SourceText {
  const bytes = readFileSync(absolutePath);
  const text = bytes.toString("utf8");

  return {
    text,
    bytes: bytes.byteLength,
    lines: countLines(text),
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function walkRepository(root: string): Walk {
  const sourceFiles: WalkedFile[] = [];
  const skipped: SkippedFile[] = [];
  const ignoredDirectories: IgnoredDirectory[] = [];

  const visit = (directory: string): void => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort(
      (left, right) => left.name.localeCompare(right.name),
    );

    for (const entry of entries) {
      const absolutePath = join(directory, entry.name);
      const path = toRepositoryPath(root, absolutePath);

      if (entry.isSymbolicLink()) {
        skipped.push({
          path,
          reason: "symbolic-link",
          detail: "not followed",
        });
        continue;
      }

      if (entry.isDirectory()) {
        const reason = IGNORED_DIRECTORIES[entry.name];
        if (reason) {
          ignoredDirectories.push({ path, reason });
        } else {
          visit(absolutePath);
        }
        continue;
      }

      if (!entry.isFile()) {
        skipped.push({
          path,
          reason: "not-source",
          detail: "not a regular file",
        });
        continue;
      }

      const extension = extensionOf(entry.name);

      if (!SOURCE_EXTENSIONS.has(extension)) {
        skipped.push({
          path,
          reason: "not-source",
          detail: extension === "" ? "no extension" : extension,
        });
      } else if (isDeclarationFile(entry.name)) {
        skipped.push({
          path,
          reason: "declaration-file",
          detail: "types only, no imports worth mapping",
        });
      } else {
        sourceFiles.push({ absolutePath, path });
      }
    }
  };

  visit(root);

  return { sourceFiles, skipped, ignoredDirectories };
}

export function fileFolder(root: string, absolutePath: string): string {
  const relativePath = toRepositoryPath(root, join(absolutePath, ".."));
  return relativePath === "" ? "." : relativePath;
}

export function fileName(absolutePath: string): string {
  return basename(absolutePath);
}
