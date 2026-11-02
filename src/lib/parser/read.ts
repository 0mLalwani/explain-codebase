import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { EDGE_KINDS, HTTP_METHODS, SKIP_REASONS } from "./types";
import type {
  Coverage,
  CoverageOutcome,
  EdgeKind,
  ImportFailure,
  KindOutcomes,
  ParsedEdge,
  ParsedFile,
  ParsedRole,
  ParsedRoute,
  ParseResult,
  SkippedFile,
} from "./types";

/*
  Validation is hand-written on purpose: the data file is a contract between
  the parser and everything after it, so reading it must fail loudly on a
  field that changed rather than produce a half-typed object.
*/

type JsonObject = Record<string, unknown>;

function fail(where: string, expected: string): never {
  throw new Error(`${where} must be ${expected}`);
}

function object(value: unknown, where: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(where, "an object");
  }
  return value as JsonObject;
}

function array(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) fail(where, "an array");
  return value;
}

function text(value: unknown, where: string): string {
  if (typeof value !== "string") fail(where, "a string");
  return value;
}

function nullableText(value: unknown, where: string): string | null {
  if (value === null) return null;
  return text(value, where);
}

function count(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    fail(where, "a non-negative integer");
  }
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  where: string,
  allowed: readonly T[],
): T {
  const parsed = text(value, where);
  if (!allowed.includes(parsed as T)) {
    fail(where, `one of ${allowed.join(", ")}`);
  }
  return parsed as T;
}

function parseFile(value: unknown, where: string): ParsedFile {
  const file = object(value, where);

  return {
    path: text(file.path, `${where}.path`),
    folder: text(file.folder, `${where}.folder`),
    name: text(file.name, `${where}.name`),
    extension: text(file.extension, `${where}.extension`),
    lines: count(file.lines, `${where}.lines`),
    bytes: count(file.bytes, `${where}.bytes`),
    hash: text(file.hash, `${where}.hash`),
    fanIn: count(file.fanIn, `${where}.fanIn`),
    fanOut: count(file.fanOut, `${where}.fanOut`),
  };
}

function parseEdge(
  value: unknown,
  where: string,
  paths: ReadonlySet<string>,
): ParsedEdge {
  const edge = object(value, where);
  const from = text(edge.from, `${where}.from`);
  const to = text(edge.to, `${where}.to`);
  const kind = oneOf(edge.kind, `${where}.kind`, EDGE_KINDS);

  if (!paths.has(from)) throw new Error(`${where}.from is not a parsed file: ${from}`);
  if (!paths.has(to)) throw new Error(`${where}.to is not a parsed file: ${to}`);

  return { from, to, kind };
}

function parseRole(
  value: unknown,
  where: string,
  paths: ReadonlySet<string>,
): ParsedRole {
  const role = object(value, where);
  const path = text(role.path, `${where}.path`);

  if (!paths.has(path)) {
    throw new Error(`${where}.path is not a parsed file: ${path}`);
  }

  return { path, role: text(role.role, `${where}.role`) };
}

function parseRoute(
  value: unknown,
  where: string,
  paths: ReadonlySet<string>,
): ParsedRoute {
  const route = object(value, where);
  const path = text(route.path, `${where}.path`);
  const pattern = text(route.pattern, `${where}.pattern`);

  if (!paths.has(path)) {
    throw new Error(`${where}.path is not a parsed file: ${path}`);
  }
  if (!pattern.startsWith("/")) {
    throw new Error(`${where}.pattern does not start at the root: ${pattern}`);
  }

  return {
    path,
    method: oneOf(route.method, `${where}.method`, HTTP_METHODS),
    pattern,
  };
}

/*
  The counts for an edge kind that produced nothing. Used for stored coverage
  written before that kind existed: a missing kind means the parser could not
  produce it then, so it reads as zero. A key that is present is still checked
  field by field.
*/
const NO_OUTCOMES: KindOutcomes = {
  found: 0,
  internal: 0,
  external: 0,
  excluded: 0,
  unresolved: 0,
};

function parseKindOutcomes(value: unknown, where: string): KindOutcomes {
  const outcomes = object(value, where);

  return {
    found: count(outcomes.found, `${where}.found`),
    internal: count(outcomes.internal, `${where}.internal`),
    external: count(outcomes.external, `${where}.external`),
    excluded: count(outcomes.excluded, `${where}.excluded`),
    unresolved: count(outcomes.unresolved, `${where}.unresolved`),
  };
}

function parseSkipped(value: unknown, where: string): SkippedFile {
  const skipped = object(value, where);

  return {
    path: text(skipped.path, `${where}.path`),
    reason: oneOf(skipped.reason, `${where}.reason`, SKIP_REASONS),
    detail: text(skipped.detail, `${where}.detail`),
  };
}

function parseFailure(value: unknown, where: string): ImportFailure {
  const failure = object(value, where);

  return {
    from: text(failure.from, `${where}.from`),
    specifier: text(failure.specifier, `${where}.specifier`),
    kind: oneOf(failure.kind, `${where}.kind`, EDGE_KINDS),
    outcome: oneOf<Extract<CoverageOutcome, "excluded" | "unresolved">>(
      failure.outcome,
      `${where}.outcome`,
      ["excluded", "unresolved"],
    ),
    reason: text(failure.reason, `${where}.reason`),
    detail: nullableText(failure.detail, `${where}.detail`),
  };
}

function parseOutcomes(
  value: unknown,
  where: string,
): Record<EdgeKind, KindOutcomes> {
  const outcomes = object(value, where);

  return {
    import: parseKindOutcomes(outcomes.import, `${where}.import`),
    "re-export": parseKindOutcomes(outcomes["re-export"], `${where}.re-export`),
    "dynamic-import": parseKindOutcomes(
      outcomes["dynamic-import"],
      `${where}.dynamic-import`,
    ),
    require: parseKindOutcomes(
      outcomes.require === undefined ? NO_OUTCOMES : outcomes.require,
      `${where}.require`,
    ),
  };
}

function parseNonLiteral(
  value: unknown,
  where: string,
): { count: number; examples: string[] } {
  const nonLiteral = object(value, where);

  return {
    count: count(nonLiteral.count, `${where}.count`),
    examples: array(nonLiteral.examples, `${where}.examples`).map(
      (item, index) => text(item, `${where}.examples[${index}]`),
    ),
  };
}

function parseCoverage(
  value: unknown,
  where: string,
  fileCount: number,
): Coverage {
  const coverage = object(value, where);

  const filesFound = count(coverage.filesFound, `${where}.filesFound`);
  const filesParsed = count(coverage.filesParsed, `${where}.filesParsed`);
  const skipped = array(coverage.skipped, `${where}.skipped`).map(
    (item, index) => parseSkipped(item, `${where}.skipped[${index}]`),
  );

  if (filesParsed !== fileCount) {
    throw new Error(
      `${where}.filesParsed is ${filesParsed} but ${fileCount} files were listed`,
    );
  }
  if (filesParsed + skipped.length !== filesFound) {
    throw new Error(
      `${where} does not add up: ${filesParsed} parsed + ${skipped.length} skipped ≠ ${filesFound} found`,
    );
  }

  const ignoredDirectories = array(
    coverage.ignoredDirectories,
    `${where}.ignoredDirectories`,
  ).map((item, index) => {
    const directory = object(item, `${where}.ignoredDirectories[${index}]`);
    return {
      path: text(
        directory.path,
        `${where}.ignoredDirectories[${index}].path`,
      ),
      reason: text(
        directory.reason,
        `${where}.ignoredDirectories[${index}].reason`,
      ),
    };
  });

  return {
    filesFound,
    filesParsed,
    skipped,
    ignoredDirectories,
    outcomes: parseOutcomes(coverage.outcomes, `${where}.outcomes`),
    nonLiteralDynamicImports: parseNonLiteral(
      coverage.nonLiteralDynamicImports,
      `${where}.nonLiteralDynamicImports`,
    ),
    nonLiteralRequires: parseNonLiteral(
      coverage.nonLiteralRequires === undefined
        ? { count: 0, examples: [] }
        : coverage.nonLiteralRequires,
      `${where}.nonLiteralRequires`,
    ),
    failures: array(coverage.failures, `${where}.failures`).map(
      (item, index) => parseFailure(item, `${where}.failures[${index}]`),
    ),
    failuresOmitted: count(
      coverage.failuresOmitted,
      `${where}.failuresOmitted`,
    ),
  };
}

function parseResult(value: unknown, where: string): ParseResult {
  const root = object(value, where);

  if (root.version !== 1) fail(`${where}.version`, "1");

  const repo = object(root.repo, `${where}.repo`);
  const files = array(root.files, `${where}.files`).map((item, index) =>
    parseFile(item, `${where}.files[${index}]`),
  );

  const paths = new Set<string>();
  for (const file of files) {
    if (paths.has(file.path)) {
      throw new Error(`${where}.files lists ${file.path} twice`);
    }
    paths.add(file.path);
  }

  const edges = array(root.edges, `${where}.edges`).map((item, index) =>
    parseEdge(item, `${where}.edges[${index}]`, paths),
  );

  const roles = array(root.roles, `${where}.roles`).map((item, index) =>
    parseRole(item, `${where}.roles[${index}]`, paths),
  );

  const routes = array(root.routes, `${where}.routes`).map((item, index) =>
    parseRoute(item, `${where}.routes[${index}]`, paths),
  );

  return {
    version: 1,
    repo: {
      name: text(repo.name, `${where}.repo.name`),
      framework: text(repo.framework, `${where}.repo.framework`),
    },
    files,
    edges,
    roles,
    routes,
    coverage: parseCoverage(root.coverage, `${where}.coverage`, files.length),
  };
}

export function stringifyParseResult(result: ParseResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}

/*
  The coverage report stored on an analysis is the same contract as the one in
  the result file, so it is read through the same validator rather than cast.
  The file count comes from the rows that were stored, which is what catches a
  map that would otherwise be drawn from a partial read.
*/
export function readCoverage(value: unknown, fileCount: number): Coverage {
  return parseCoverage(value, "coverage", fileCount);
}

export function writeParseResult(filePath: string, result: ParseResult): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, stringifyParseResult(result), "utf8");
}

export function readParseResult(filePath: string): ParseResult {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch (error) {
    throw new Error(
      `Could not read ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `${filePath} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return parseResult(json, filePath);
}
