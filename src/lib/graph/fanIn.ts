import type { ParsedEdge } from "../parser/types";

/*
  Two features rank files by how many things import them, so the count is
  defined once. Fan-in counts distinct importing files, not edges: an import
  and a re-export from the same file are one thing leaning on it, which mirrors
  the parser's contract rather than trusting the stored counts.
*/

function uniqueEdgeKey(edge: ParsedEdge): string {
  return `${edge.from}\u0000${edge.to}`;
}

export type KnownFile = { path: string };

export function fanInByPath(
  files: readonly KnownFile[],
  edges: readonly ParsedEdge[],
): Map<string, number> {
  const counts = new Map<string, number>(
    files.map((file) => [file.path, 0]),
  );
  const seen = new Set<string>();

  for (const edge of edges) {
    if (!counts.has(edge.from) || !counts.has(edge.to)) {
      throw new Error(
        `Edge ${edge.from} -> ${edge.to} does not start and end in a parsed file.`,
      );
    }

    const key = uniqueEdgeKey(edge);
    if (seen.has(key)) continue;
    seen.add(key);

    counts.set(edge.to, (counts.get(edge.to) ?? 0) + 1);
  }

  return counts;
}
