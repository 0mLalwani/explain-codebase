import { relative, resolve } from "node:path";

import { parseRepository } from "../src/lib/parser/parse";
import {
  readParseResult,
  stringifyParseResult,
  writeParseResult,
} from "../src/lib/parser/read";
import type {
  EdgeKind,
  KindOutcomes,
  ParseResult,
} from "../src/lib/parser/types";
import { EDGE_KINDS } from "../src/lib/parser/types";

const KIND_LABELS: Record<EdgeKind, string> = {
  import: "imports",
  "re-export": "re-exports",
  "dynamic-import": "dynamic",
  require: "requires",
};

const USAGE = `Usage: npm run parse -- <directory> [--out <file>] [--verify]

  <directory>     the repository to parse
  --out <file>    write the whole result there as JSON
  --verify        read that file back through the validator and compare

Examples:
  npm run parse -- .
  npm run parse -- . --out parse-result.json --verify`;

type Args = {
  directory: string;
  out: string | null;
  verify: boolean;
};

const VALUE_FLAGS = new Set(["--out"]);

function parseArgs(argv: readonly string[]): Args {
  let directory: string | null = null;
  let out: string | null = null;
  let verify = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--out") {
      const value = argv[index + 1];
      if (!value || VALUE_FLAGS.has(value)) {
        throw new Error("--out needs a file path.");
      }
      out = value;
      index += 1;
      continue;
    }

    if (argument === "--verify") {
      verify = true;
      continue;
    }

    if (argument.startsWith("-")) {
      throw new Error(`Unknown option ${argument}.`);
    }

    if (directory !== null) {
      throw new Error(`Only one directory can be parsed; got ${argument} too.`);
    }

    directory = argument;
  }

  if (directory === null) {
    throw new Error("Pass a directory to parse.");
  }

  if (verify && out === null) {
    throw new Error("--verify reads back what --out wrote, so pass --out too.");
  }

  return { directory, out, verify };
}

function row(label: string, value: string | number): void {
  console.log(`${label.padEnd(15)}${value}`);
}

function tally(outcomes: KindOutcomes): string {
  return [
    `internal ${outcomes.internal}`,
    `external ${outcomes.external}`,
    `excluded ${outcomes.excluded}`,
    `unresolved ${outcomes.unresolved}`,
  ].join(", ");
}

function printResult(result: ParseResult): void {
  const { coverage, files, edges } = result;

  console.log("");
  row("repository", result.repo.name);
  row("framework", result.repo.framework);
  console.log("");

  row("files found", coverage.filesFound);
  row("  parsed", coverage.filesParsed);
  row("  skipped", coverage.skipped.length);

  const byReason = new Map<string, string[]>();
  for (const entry of coverage.skipped) {
    const examples = byReason.get(entry.reason) ?? [];
    examples.push(entry.path);
    byReason.set(entry.reason, examples);
  }

  for (const [reason, examples] of [...byReason].sort()) {
    const shown = examples.slice(0, 3).join(", ");
    const more =
      examples.length > 3 ? ` (+${examples.length - 3} more)` : "";
    console.log(`${`    ${reason}`.padEnd(22)}${examples.length}  ${shown}${more}`);
  }

  if (coverage.ignoredDirectories.length > 0) {
    console.log(
      `${"ignored dirs".padEnd(15)}${coverage.ignoredDirectories.length}  ${coverage.ignoredDirectories
        .map((directory) => `${directory.path} (${directory.reason})`)
        .join(", ")}`,
    );
  }

  console.log("");
  row("folders", new Set(files.map((file) => file.folder)).size);
  row(
    "edges",
    `${edges.length}  ${EDGE_KINDS.map(
      (kind) => `${kind} ${edges.filter((edge) => edge.kind === kind).length}`,
    ).join(", ")}`,
  );

  const roleCounts = new Map<string, number>();
  for (const assignment of result.roles) {
    roleCounts.set(assignment.role, (roleCounts.get(assignment.role) ?? 0) + 1);
  }
  row(
    "roles",
    `${result.roles.length}  ${[...roleCounts]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([role, count]) => `${role} ${count}`)
      .join(", ")}`,
  );
  row("routes", result.routes.length);
  for (const route of result.routes.slice(0, 10)) {
    console.log(
      `  ${route.method.padEnd(7)}${route.pattern}  ${route.path}`,
    );
  }
  if (result.routes.length > 10) {
    console.log(`  (+${result.routes.length - 10} more not shown)`);
  }

  for (const kind of EDGE_KINDS) {
    const outcomes = coverage.outcomes[kind];
    row(KIND_LABELS[kind], `found ${outcomes.found}  ${tally(outcomes)}`);
  }

  row(
    "non-literal",
    `${coverage.nonLiteralDynamicImports.count} dynamic import(s) without a literal string`,
  );
  for (const example of coverage.nonLiteralDynamicImports.examples.slice(0, 3)) {
    console.log(`  ${example}`);
  }

  row(
    "non-literal",
    `${coverage.nonLiteralRequires.count} require() call(s) without a literal string`,
  );
  for (const example of coverage.nonLiteralRequires.examples.slice(0, 3)) {
    console.log(`  ${example}`);
  }

  console.log("");
  row("failures", coverage.failures.length + coverage.failuresOmitted);
  for (const failure of coverage.failures.slice(0, 8)) {
    const detail = failure.detail ? `  ${failure.detail}` : "";
    console.log(
      `  ${failure.outcome}  ${failure.from}  "${failure.specifier}"  ${failure.reason}${detail}`,
    );
  }
  if (coverage.failuresOmitted > 0) {
    console.log(`  (+${coverage.failuresOmitted} more not kept as examples)`);
  }
}

function main(): void {
  const argv = process.argv.slice(2);

  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return;
  }

  const args = parseArgs(argv);
  const started = Date.now();
  const result = parseRepository(args.directory);

  printResult(result);
  console.log("");

  if (args.out !== null) {
    const outputPath = resolve(process.cwd(), args.out);
    writeParseResult(outputPath, result);

    const shown = relative(process.cwd(), outputPath) || outputPath;
    console.log(`${"written".padEnd(15)}${shown}`);

    if (args.verify) {
      const readBack = readParseResult(outputPath);
      if (stringifyParseResult(readBack) !== stringifyParseResult(result)) {
        throw new Error(
          `${shown} did not read back as what was written; the shape changed on the way through.`,
        );
      }
      console.log(
        `${"read back".padEnd(15)}ok, ${readBack.files.length} files, ${readBack.edges.length} edges, identical`,
      );
    }
  }

  console.log(
    `${"took".padEnd(15)}${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
