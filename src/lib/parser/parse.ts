import { basename, dirname, resolve as resolvePath } from "node:path";

import { Project, type SourceFile } from "ts-morph";

import { roleCategories } from "../roles/taxonomy";
import { ADAPTERS } from "./adapters";
import { fallbackAdapter } from "./adapters/fallback";import { scanImports, type RawImport } from "./imports";
import { toRepositoryPath } from "./paths";
import { createModuleResolver } from "./resolve";
import { readSourceText, walkRepository } from "./walk";
import type {
  AdapterInput,
  AdapterOutput,
  CoverageOutcome,
  EdgeKind,
  FileSummary,
  FrameworkAdapter,
  ImportFailure,
  KindOutcomes,
  ParsedEdge,
  ParsedFile,
  ParsedRole,
  ParsedRoute,
  ParseResult,
  SkippedFile,
} from "./types";
import { HTTP_METHODS } from "./types";

/* Examples, not just counts. Capped so a broken repository can't grow the
   data file without limit; failuresOmitted says how many weren't kept. */
const MAX_FAILURE_EXAMPLES = 100;
const MAX_NON_LITERAL_EXAMPLES = 20;

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

type ScannedFile = {
  absolutePath: string;
  file: ParsedFile;
  sourceFile: SourceFile;
  imports: RawImport[];
  nonLiteralDynamicImports: Array<{ line: number; text: string }>;
  nonLiteralRequires: Array<{ line: number; text: string }>;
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

/*
  The adapter's output is checked against the parsed files and its own
  taxonomy. A role or route naming a file that was not parsed is a bug in the
  adapter, not data to store. Identical method+pattern pairs are one route,
  because two pages cannot be two URLs.
*/
function checkedOutput(
  output: AdapterOutput,
  framework: string,
  paths: ReadonlySet<string>,
): { roles: ParsedRole[]; routes: ParsedRoute[] } {
  const allowed = new Set(roleCategories(framework).map((entry) => entry.id));
  const roleByPath = new Map<string, string>();

  for (const assignment of output.roles) {
    if (!paths.has(assignment.path)) {
      throw new Error(
        `Adapter "${framework}" named a role for ${assignment.path}, which was not parsed.`,
      );
    }
    if (!allowed.has(assignment.role)) {
      throw new Error(
        `Adapter "${framework}" used role "${assignment.role}", which its taxonomy does not declare.`,
      );
    }
    const previous = roleByPath.get(assignment.path);
    if (previous !== undefined) {
      throw new Error(
        `Adapter "${framework}" gave ${assignment.path} two roles: "${previous}" and "${assignment.role}".`,
      );
    }
    roleByPath.set(assignment.path, assignment.role);
  }

  const seenRoutes = new Set<string>();
  const routes: ParsedRoute[] = [];

  for (const route of output.routes) {
    if (!paths.has(route.path)) {
      throw new Error(
        `Adapter "${framework}" declared a route on ${route.path}, which was not parsed.`,
      );
    }
    if (!(HTTP_METHODS as readonly string[]).includes(route.method)) {
      throw new Error(
        `Adapter "${framework}" declared the route method "${route.method}".`,
      );
    }
    if (!route.pattern.startsWith("/")) {
      throw new Error(
        `Adapter "${framework}" declared the route "${route.pattern}", which does not start at the root.`,
      );
    }

    const key = `${route.method}\u0000${route.pattern}`;
    if (seenRoutes.has(key)) continue;
    seenRoutes.add(key);
    routes.push(route);
  }

  const roles = [...roleByPath]
    .map(([path, role]) => ({ path, role }))
    .sort((left, right) => compareText(left.path, right.path));

  routes.sort(
    (left, right) =>
      compareText(left.pattern, right.pattern) ||
      compareText(left.method, right.method) ||
      compareText(left.path, right.path),
  );

  return { roles, routes };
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
      nonLiteralRequires: scan.nonLiteralRequires,
      sourceFile,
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
    require: emptyOutcomes(),
  } satisfies Record<EdgeKind, KindOutcomes>;

  const nonLiteralExamples: string[] = [];
  const nonLiteralRequireExamples: string[] = [];
  let nonLiteralCount = 0;
  let nonLiteralRequireCount = 0;
  let failuresOmitted = 0;

  const recordFailure = (failure: ImportFailure): void => {
    if (failures.length < MAX_FAILURE_EXAMPLES) failures.push(failure);
    else failuresOmitted += 1;
  };

  const countNonLiteral = (
    entries: readonly { line: number; text: string }[],
    examples: string[],
    path: string,
  ): number => {
    let total = 0;

    for (const nonLiteral of entries) {
      total += 1;
      if (examples.length < MAX_NON_LITERAL_EXAMPLES) {
        examples.push(
          `${path}:${nonLiteral.line} ${truncate(nonLiteral.text, 120)}`,
        );
      }
    }

    return total;
  };

  for (const entry of scanned) {
    nonLiteralCount += countNonLiteral(
      entry.nonLiteralDynamicImports,
      nonLiteralExamples,
      entry.file.path,
    );
    nonLiteralRequireCount += countNonLiteral(
      entry.nonLiteralRequires,
      nonLiteralRequireExamples,
      entry.file.path,
    );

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

  const sourceByPath = new Map(
    scanned.map((entry) => [entry.file.path, entry.sourceFile]),
  );

  const adapterInput: AdapterInput = {
    files: summaries,
    sources: summaries.map((file) => {
      const sourceFile = sourceByPath.get(file.path);
      if (sourceFile === undefined) {
        throw new Error(`No parsed source was kept for ${file.path}.`);
      }
      return { file, sourceFile };
    }),
  };

  const adapter =
    [...(options.adapters ?? ADAPTERS), fallbackAdapter].find((candidate) =>
      candidate.detect(adapterInput),
    ) ?? fallbackAdapter;

  const output = checkedOutput(
    adapter.analyze(adapterInput),
    adapter.id,
    parsedPaths,
  );

  return {
    version: 1,
    repo: {
      name: basename(root),
      framework: adapter.id,
    },
    files,
    edges,
    roles: output.roles,
    routes: output.routes,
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
      nonLiteralRequires: {
        count: nonLiteralRequireCount,
        examples: nonLiteralRequireExamples,
      },
      failures,
      failuresOmitted,
    },
  };
}
