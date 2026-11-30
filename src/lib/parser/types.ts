import type { SourceFile } from "ts-morph";

/*
  The shape written to disk is a contract. Everything that draws the map reads
  it and derives from it rather than reshaping it, so this file is the single
  place the output is described.
*/

export const EDGE_KINDS = [
  "import",
  "re-export",
  "dynamic-import",
  "require",
] as const;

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

/** The methods a route row may name. Nothing outside this list is stored. */
export const HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;

export type HttpMethod = (typeof HTTP_METHODS)[number];

/** One role per file, decided by the framework adapter. */
export type ParsedRole = {
  path: string;
  role: string;
};

/** A route exists only when the adapter recovered method and full pattern. */
export type ParsedRoute = {
  /** The file that declares the route. */
  path: string;
  method: HttpMethod;
  /** Full path, always starting with "/". */
  pattern: string;
};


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
  /** require() calls whose argument isn't a literal string: no edge, counted. */
  nonLiteralRequires: {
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
  roles: ParsedRole[];
  routes: ParsedRoute[];
  coverage: Coverage;
};

/** What an adapter gets to look at: paths, not contents. */
export type FileSummary = Pick<ParsedFile, "path" | "folder" | "name" | "extension">;

/** A parsed source file paired with its summary, for adapters that read syntax. */
export type AdapterSource = {
  file: FileSummary;
  sourceFile: SourceFile;
};

export type AdapterInput = {
  files: readonly FileSummary[];
  sources: readonly AdapterSource[];
};

export type AdapterOutput = {
  roles: ParsedRole[];
  routes: ParsedRoute[];
};

export type FrameworkAdapter = {
  id: string;
  /**
   * First adapter to return true wins; the fallback always returns true.
   * Detection sees the parsed syntax too, because a dependency named in a file
   * is better evidence than a folder name.
   */
  detect: (input: AdapterInput) => boolean;
  /**
   * Names roles and recovers routes. An adapter may only emit a role its
   * taxonomy declares, and a route only when method and pattern both come from
   * the syntax with no inference.
   */
  analyze: (input: AdapterInput) => AdapterOutput;
};
