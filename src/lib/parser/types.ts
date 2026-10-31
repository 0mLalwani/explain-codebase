/*
  The shape written to disk is a contract. Phase 4 and everything after reads
  it and derives from it rather than reshaping it, so this file is the single
  place the output is described.
*/

export const EDGE_KINDS = ["import", "re-export", "dynamic-import"] as const;

export type EdgeKind = (typeof EDGE_KINDS)[number];

export type ParsedFile = {
  /** Repository-relative, always POSIX separators. */
  path: string;
  /** Repository-relative folder, "." for files at the root. */
  folder: string;
  name: string;
  extension: string;
  lines: number;
  bytes: number;
  /** sha256 of the file's bytes. */
  hash: string;
  fanIn: number;
  fanOut: number;
};

export type ParsedEdge = {
  from: string;
  to: string;
  kind: EdgeKind;
};

export const SKIP_REASONS = [
  "not-source",
  "declaration-file",
  "symbolic-link",
  "unreadable",
] as const;

export type SkipReason = (typeof SKIP_REASONS)[number];

export type SkippedFile = {
  path: string;
  reason: SkipReason;
  detail: string;
};

export type CoverageOutcome = "internal" | "external" | "excluded" | "unresolved";

export type KindOutcomes = Record<CoverageOutcome, number> & {
  found: number;
};

export type ImportFailure = {
  from: string;
  specifier: string;
  kind: EdgeKind;
  outcome: "excluded" | "unresolved";
  reason: string;
  detail: string | null;
};

export type IgnoredDirectory = {
  path: string;
  reason: string;
};

export type Coverage = {
  filesFound: number;
  filesParsed: number;
  /** Every file not parsed, with a reason. filesParsed + skipped.length = filesFound. */
  skipped: SkippedFile[];
  ignoredDirectories: IgnoredDirectory[];
  outcomes: Record<EdgeKind, KindOutcomes>;
  /** Dynamic imports whose argument isn't a literal string: no edge, counted. */
  nonLiteralDynamicImports: {
    count: number;
    examples: string[];
  };
  /** Examples of excluded and unresolved imports, capped. */
  failures: ImportFailure[];
  failuresOmitted: number;
};

export type ParseResult = {
  version: 1;
  repo: {
    name: string;
    /** The id of the adapter that claimed this repository. */
    framework: string;
  };
  files: ParsedFile[];
  edges: ParsedEdge[];
  coverage: Coverage;
};

/** What an adapter gets to look at: paths, not contents. */
export type FileSummary = Pick<ParsedFile, "path" | "folder" | "name" | "extension">;

export type FrameworkAdapter = {
  id: string;
  /** First adapter to return true wins; the fallback always returns true. */
  detect: (files: readonly FileSummary[]) => boolean;
};
