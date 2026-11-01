import type { ParsedEdge } from "../parser/types";

/*
  Blast radius and dependency chain are one walk read in opposite directions.
  An edge points from importer to imported, so following it forwards gives what
  a file needs and backwards gives what would break if it changed.

  Two levels by default, and two is the only depth offered: a third level on a
  real repository reaches most of it, which is not an answer to "what breaks".
*/

export const WALK_DEPTH = 2;

export type WalkDirection = "in" | "out";

export type WalkLevel = {
  /** 1 for something a file imports directly, 2 for one step further out. */
  depth: number;
  paths: string[];
};

export type WalkResult = {
  from: string;
  direction: WalkDirection;
  depth: number;
  /** Nearest level first; a file appears once, at its shortest distance. */
  levels: WalkLevel[];
  total: number;
};

export type WalkOptions = {
  edges: readonly ParsedEdge[];
  from: string;
  direction: WalkDirection;
  depth?: number;
};

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function addTo(
  map: Map<string, Set<string>>,
  key: string,
  value: string,
): void {
  let held = map.get(key);
  if (!held) {
    held = new Set<string>();
    map.set(key, held);
  }
  held.add(value);
}

export function walkEdges({
  edges,
  from,
  direction,
  depth = WALK_DEPTH,
}: WalkOptions): WalkResult {
  if (depth < 1) throw new Error(`Walk depth must be at least 1, got ${depth}.`);

  const next = new Map<string, Set<string>>();

  for (const edge of edges) {
    if (direction === "out") addTo(next, edge.from, edge.to);
    else addTo(next, edge.to, edge.from);
  }

  // Breadth first, so the first time a file is reached is its shortest
  // distance and it can never appear on two levels.
  const seen = new Set<string>([from]);
  const levels: WalkLevel[] = [];
  let frontier = [from];

  for (let level = 1; level <= depth && frontier.length > 0; level += 1) {
    const paths = new Set<string>();

    for (const path of frontier) {
      for (const neighbour of next.get(path) ?? []) {
        if (seen.has(neighbour)) continue;
        seen.add(neighbour);
        paths.add(neighbour);
      }
    }

    const sorted = [...paths].sort(compareText);
    if (sorted.length > 0) levels.push({ depth: level, paths: sorted });
    frontier = sorted;
  }

  return {
    from,
    direction,
    depth,
    levels,
    total: levels.reduce((total, level) => total + level.paths.length, 0),
  };
}
