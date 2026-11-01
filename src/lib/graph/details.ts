import type { ParsedEdge } from "../parser/types";
import { fanInByPath } from "./fanIn";
import type { SourceFile } from "./fold";

/*
  Everything the detail pane shows is arithmetic over the files and the edge
  list. Counts and the rows underneath them come from the same walk, so a row
  can never disagree with the number above it.
*/

const SUMMARY_TOP_COUNT = 10;

export type RankedFile = {
  path: string;
  fanIn: number;
};

export type RepositorySummary = {
  fileCount: number;
  /** Every resolved edge, which is what "imports" means here. */
  importCount: number;
  /** Highest fan-in first, capped so the resting state stays scannable. */
  mostDependedOn: RankedFile[];
};

export type FileDetail = {
  file: SourceFile;
  /** Files this one imports, each once, sorted. */
  imports: string[];
  /** Files that import this one, each once, sorted. */
  importers: string[];
};

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function summariseRepository(
  files: readonly SourceFile[],
  edges: readonly ParsedEdge[],
): RepositorySummary {
  const fanIn = fanInByPath(files, edges);

  const mostDependedOn = files
    .map((file) => ({ path: file.path, fanIn: fanIn.get(file.path) ?? 0 }))
    .filter((file) => file.fanIn > 0)
    .sort(
      (left, right) =>
        right.fanIn - left.fanIn || compareText(left.path, right.path),
    )
    .slice(0, SUMMARY_TOP_COUNT);

  return {
    fileCount: files.length,
    importCount: edges.length,
    mostDependedOn,
  };
}

export function describeFile(
  files: readonly SourceFile[],
  edges: readonly ParsedEdge[],
  path: string,
): FileDetail {
  const file = files.find((candidate) => candidate.path === path);
  if (!file) {
    throw new Error(`Cannot describe unknown file ${path}.`);
  }

  const imports = new Set<string>();
  const importers = new Set<string>();

  for (const edge of edges) {
    if (edge.from === path) imports.add(edge.to);
    if (edge.to === path) importers.add(edge.from);
  }

  return {
    file,
    imports: [...imports].sort(compareText),
    importers: [...importers].sort(compareText),
  };
}
