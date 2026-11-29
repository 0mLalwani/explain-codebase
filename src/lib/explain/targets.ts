import type { FoldResult, Module } from "@/lib/graph/fold";
import type { ParsedEdge } from "@/lib/parser/types";

/*
  What an explanation is allowed to see. The pane and the server both call these
  functions, so the paths rendered as links are exactly the paths the model was
  handed. Nothing here walks the graph: one hop out, and the edge list says which
  files that is.
*/

export type ExplanationTarget =
  | { kind: "file"; path: string }
  | { kind: "folder"; id: string };

export function targetKey(target: ExplanationTarget): string {
  return target.kind === "file"
    ? `file:${target.path}`
    : `folder:${target.id}`;
}

function sortedUnique(paths: Iterable<string>): string[] {
  return [...new Set(paths)].sort((left, right) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
}

export type FileNeighbours = {
  /** Files this one imports. */
  imports: string[];
  /** Files that import this one. */
  importers: string[];
  /** The target and every direct neighbour, deduplicated. */
  shown: string[];
};

export function fileNeighbourPaths(
  edges: readonly ParsedEdge[],
  path: string,
): FileNeighbours {
  const imports: string[] = [];
  const importers: string[] = [];

  for (const edge of edges) {
    if (edge.from === path) imports.push(edge.to);
    if (edge.to === path) importers.push(edge.from);
  }

  const uniqueImports = sortedUnique(imports);
  const uniqueImporters = sortedUnique(importers);

  return {
    imports: uniqueImports,
    importers: uniqueImporters,
    shown: sortedUnique([path, ...uniqueImports, ...uniqueImporters]),
  };
}

export type FolderEdge = {
  path: string;
  /** Edges between this file and the folder. */
  edges: number;
};

export type FolderNeighbours = {
  folder: Module;
  /** Files inside the folder. */
  files: string[];
  /** Files outside that import into the folder. */
  incoming: FolderEdge[];
  /** Files outside that the folder imports. */
  outgoing: FolderEdge[];
  /** Every path the folder explanation is allowed to name. */
  shown: string[];
};

function countEdges(
  edges: readonly ParsedEdge[],
  inside: ReadonlySet<string>,
  direction: "in" | "out",
): FolderEdge[] {
  const counts = new Map<string, number>();

  for (const edge of edges) {
    const crosses =
      direction === "in"
        ? inside.has(edge.to) && !inside.has(edge.from)
        : inside.has(edge.from) && !inside.has(edge.to);

    if (!crosses) continue;

    const outside = direction === "in" ? edge.from : edge.to;
    counts.set(outside, (counts.get(outside) ?? 0) + 1);
  }

  return [...counts]
    .map(([path, count]) => ({ path, edges: count }))
    .sort(
      (left, right) =>
        right.edges - left.edges ||
        (left.path < right.path ? -1 : left.path > right.path ? 1 : 0),
    );
}

export function folderNeighbourPaths(
  folded: FoldResult,
  edges: readonly ParsedEdge[],
  id: string,
): FolderNeighbours {
  const folder = folded.modules.find((entry) => entry.id === id);
  if (!folder) {
    throw new Error(`Cannot explain unknown folder ${id}.`);
  }

  const files = folder.files.map((file) => file.path);
  const inside = new Set(files);
  const incoming = countEdges(edges, inside, "in");
  const outgoing = countEdges(edges, inside, "out");

  return {
    folder,
    files,
    incoming,
    outgoing,
    shown: sortedUnique([
      ...files,
      ...incoming.map((entry) => entry.path),
      ...outgoing.map((entry) => entry.path),
    ]),
  };
}
