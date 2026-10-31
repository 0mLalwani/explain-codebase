import { basename, dirname, resolve as resolvePath } from "node:path";

import { Project } from "ts-morph";

import { fallbackAdapter } from "./adapters/fallback";
import { scanImports, type RawImport } from "./imports";
import { toRepositoryPath } from "./paths";
import { createModuleResolver } from "./resolve";
import { readSourceText, walkRepository } from "./walk";
import type {
  CoverageOutcome,
  EdgeKind,
  FileSummary,
  FrameworkAdapter,
  ImportFailure,
  KindOutcomes,
  ParsedEdge,
  ParsedFile,
  ParseResult,
  SkippedFile,
} from "./types";

/* Examples, not just counts. Capped so a broken repository can't grow the
   data file without limit; failuresOmitted says how many weren't kept. */
const MAX_FAILURE_EXAMPLES = 100;
const MAX_NON_LITERAL_EXAMPLES = 20;

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

type ScannedFile = {
  absolutePath: string;
  file: ParsedFile;
  imports: RawImport[];
  nonLiteralDynamicImports: Array<{ line: number; text: string }>;
};

function emptyOutcomes(): KindOutcomes {
  return { found: 0, internal: 0, external: 0, excluded: 0, unresolved: 0 };
}

function truncate(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

/*
  An import that resolved to something inside the repository but not to a
  parsed file: say which reason applies rather than lumping every one together.
*/
function exclusionReason(
  targetPath: string,
  skipped: ReadonlyMap<string, SkippedFile>,
  ignoredDirectories: readonly string[],
): string {
  const skippedEntry = skipped.get(targetPath);
  if (skippedEntry) return skippedEntry.reason;

  const ignored = ignoredDirectories.some(
    (directory) =>
      targetPath === directory || targetPath.startsWith(`${directory}/`),
  );
  if (ignored) return "ignored-directory";

  return "not-in-selection";
}

export function parseRepository(
  directory: string,
  options: { adapters?: readonly FrameworkAdapter[] } = {},
): ParseResult {
  const root = resolvePath(directory);
  const resolver = createModuleResolver(root);
  const walk = walkRepository(root);

  const skipped: SkippedFile[] = [...walk.skipped];
  const skippedByPath = new Map(
    walk.skipped.map((entry) => [entry.path, entry]),
  );
  const ignoredDirectories = walk.ignoredDirectories.map(
    (directory) => directory.path,
  );

  const project = new Project({
    compilerOptions: resolver.compilerOptions,
    skipFileDependencyResolution: true,
  });

  const scanned: ScannedFile[] = [];

  for (const candidate of walk.sourceFiles) {
    let source;
    try {
      source = readSourceText(candidate.absolutePath);
    } catch (error) {
      const entry: SkippedFile = {
        path: candidate.path,
        reason: "unreadable",
        detail: error instanceof Error ? error.message : String(error),
      };
      skipped.push(entry);
      skippedByPath.set(entry.path, entry);
      continue;
    }

    const name = basename(candidate.absolutePath);
    const relativeFolder = toRepositoryPath(
      root,
      dirname(candidate.absolutePath),
    );
    const folder = relativeFolder === "" ? "." : relativeFolder;
    const dot = name.lastIndexOf(".");

    const sourceFile = project.createSourceFile(
      candidate.absolutePath,
      source.text,
      { overwrite: true },
    );
    const scan = scanImports(sourceFile);

    scanned.push({
      absolutePath: candidate.absolutePath,
      imports: scan.imports,
      nonLiteralDynamicImports: scan.nonLiteralDynamicImports,
      file: {
        path: candidate.path,
        folder,
        name,
        extension: dot <= 0 ? "" : name.slice(dot),
        lines: source.lines,
        bytes: source.bytes,
        hash: source.hash,
        fanIn: 0,
        fanOut: 0,
      },
    });
  }

  const parsedPaths = new Set(scanned.map((entry) => entry.file.path));

  const edges: ParsedEdge[] = [];
  const seenEdges = new Set<string>();
  const failures: ImportFailure[] = [];
  const outcomes = {
    import: emptyOutcomes(),
    "re-export": emptyOutcomes(),
    "dynamic-import": emptyOutcomes(),
  } satisfies Record<EdgeKind, KindOutcomes>;

  const nonLiteralExamples: string[] = [];
  let nonLiteralCount = 0;
  let failuresOmitted = 0;

  const recordFailure = (failure: ImportFailure): void => {
    if (failures.length < MAX_FAILURE_EXAMPLES) failures.push(failure);
    else failuresOmitted += 1;
  };

  for (const entry of scanned) {
    for (const nonLiteral of entry.nonLiteralDynamicImports) {
      nonLiteralCount += 1;
      if (nonLiteralExamples.length < MAX_NON_LITERAL_EXAMPLES) {
        nonLiteralExamples.push(
          `${entry.file.path}:${nonLiteral.line} ${truncate(nonLiteral.text, 120)}`,
        );
      }
    }

    for (const rawImport of entry.imports) {
      const counts = outcomes[rawImport.kind];
      counts.found += 1;

      const resolution = resolver.resolve(
        entry.absolutePath,
        rawImport.specifier,
      );

      if (resolution.kind === "internal") {
        const targetPath = toRepositoryPath(root, resolution.absolutePath);

        if (parsedPaths.has(targetPath)) {
          counts.internal += 1;

          const key = `${entry.file.path}\u0000${targetPath}\u0000${rawImport.kind}`;
          if (!seenEdges.has(key)) {
            seenEdges.add(key);
            edges.push({
              from: entry.file.path,
              to: targetPath,
              kind: rawImport.kind,
            });
          }
          continue;
        }

        counts.excluded += 1;
        recordFailure({
          from: entry.file.path,
          specifier: rawImport.specifier,
          kind: rawImport.kind,
          outcome: "excluded",
          reason: exclusionReason(
            targetPath,
            skippedByPath,
            ignoredDirectories,
          ),
          detail: targetPath,
        });
        continue;
      }

      if (resolution.kind === "external") {
        counts.external += 1;
        continue;
      }

      const outcome: CoverageOutcome = resolution.kind;
      counts[outcome] += 1;
      recordFailure({
        from: entry.file.path,
        specifier: rawImport.specifier,
        kind: rawImport.kind,
        outcome: resolution.kind,
        reason: resolution.reason,
        detail: resolution.detail,
      });
    }
  }

  // Fan counts come from the deduplicated edge list, and count distinct
  // neighbours: importing the same file twice from two statements is one link.
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  for (const edge of edges) {
    const targets = outgoing.get(edge.from) ?? new Set<string>();
    targets.add(edge.to);
    outgoing.set(edge.from, targets);

    const sources = incoming.get(edge.to) ?? new Set<string>();
    sources.add(edge.from);
    incoming.set(edge.to, sources);
  }

  for (const entry of scanned) {
    entry.file.fanOut = outgoing.get(entry.file.path)?.size ?? 0;
    entry.file.fanIn = incoming.get(entry.file.path)?.size ?? 0;
  }

  const files = scanned
    .map((entry) => entry.file)
    .sort((left, right) => compareText(left.path, right.path));

  edges.sort(
    (left, right) =>
      compareText(left.from, right.from) ||
      compareText(left.to, right.to) ||
      compareText(left.kind, right.kind),
  );

  failures.sort(
    (left, right) =>
      compareText(left.from, right.from) ||
      compareText(left.specifier, right.specifier) ||
      compareText(left.kind, right.kind),
  );

  skipped.sort((left, right) => compareText(left.path, right.path));

  const summaries: FileSummary[] = files.map(
    ({ path, folder, name, extension }) => ({
      path,
      folder,
      name,
      extension,
    }),
  );

  const adapter =
    [...(options.adapters ?? []), fallbackAdapter].find((candidate) =>
      candidate.detect(summaries),
    ) ?? fallbackAdapter;

  return {
    version: 1,
    repo: {
      name: basename(root),
      framework: adapter.id,
    },
    files,
    edges,
    coverage: {
      filesFound: files.length + skipped.length,
      filesParsed: files.length,
      skipped,
      ignoredDirectories: walk.ignoredDirectories,
      outcomes,
      nonLiteralDynamicImports: {
        count: nonLiteralCount,
        examples: nonLiteralExamples,
      },
      failures,
      failuresOmitted,
    },
  };
}
