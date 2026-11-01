import type { ParsedEdge } from "../parser/types";
import type { KnownFile } from "./fanIn";
import { fanInByPath } from "./fanIn";

/*
  Four facts about the edge list, and nothing else. No model reads this, no
  model writes the sentences: each one is a fixed string, and every row under
  it is arithmetic over the same edges the map draws.

  Order matters and is fixed by the caller: what nothing imports leads, because
  that is where reading starts. Loops and long files read closer to a verdict,
  so they go underneath.
*/

export const WIDELY_IMPORTED_MIN = 25;
export const LONG_FILE_LINES = 1000;

export const INSIGHT_SENTENCES = {
  nothingImports:
    "No import points at these, so this is where reading starts.",
  loops: "These import each other, directly or through files in between.",
  widelyImported: `More than ${WIDELY_IMPORTED_MIN} files import these.`,
  longFiles: `Over ${LONG_FILE_LINES.toLocaleString("en-US")} lines.`,
} as const;

export type Loop = {
  /** Files caught in the loop, which is at least the length of `cycle`. */
  size: number;
  /**
   * One real loop through it: first and last entry are the same file, and
   * every step between them is an edge the parser resolved.
   */
  cycle: string[];
};

export type Insights = {
  nothingImports: {
    paths: string[];
    /** Zero fan-in files the framework or toolchain reaches; counted, not listed. */
    reached: number;
  };
  loops: Loop[];
  widelyImported: { path: string; fanIn: number }[];
  longFiles: { path: string; lines: number }[];
};

export type InsightFile = KnownFile & { lines: number };

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function requireNumber(
  map: ReadonlyMap<string, number>,
  key: string,
  what: string,
): number {
  const value = map.get(key);
  if (value === undefined) throw new Error(`${what} is missing for ${key}.`);
  return value;
}

function adjacencyOf(edges: readonly ParsedEdge[]): Map<string, string[]> {
  const next = new Map<string, Set<string>>();

  for (const edge of edges) {
    let held = next.get(edge.from);
    if (!held) {
      held = new Set<string>();
      next.set(edge.from, held);
    }
    held.add(edge.to);
  }

  const adjacency = new Map<string, string[]>();
  for (const [path, held] of next) {
    adjacency.set(path, [...held].sort(compareText));
  }

  return adjacency;
}

/*
  Tarjan's strongly connected components, driven by an explicit stack. A real
  repository nests thousands of imports deep and a recursive version dies of a
  blown call stack; this one's memory is bounded by the graph, not the depth.

  Every file in a component of two or more reaches every other, so each such
  component is one loop.
*/
function findLoops(
  files: readonly string[],
  adjacency: ReadonlyMap<string, readonly string[]>,
): { size: number; members: string[] }[] {
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const loops: { size: number; members: string[] }[] = [];
  let next = 0;

  for (const root of files) {
    if (order.has(root)) continue;

    order.set(root, next);
    low.set(root, next);
    next += 1;
    stack.push(root);
    onStack.add(root);

    const frames: { node: string; at: number }[] = [{ node: root, at: 0 }];

    while (frames.length > 0) {
      const frame = frames[frames.length - 1];
      const neighbours = adjacency.get(frame.node) ?? [];

      if (frame.at < neighbours.length) {
        const neighbour = neighbours[frame.at];
        frame.at += 1;

        if (!order.has(neighbour)) {
          order.set(neighbour, next);
          low.set(neighbour, next);
          next += 1;
          stack.push(neighbour);
          onStack.add(neighbour);
          frames.push({ node: neighbour, at: 0 });
        } else if (onStack.has(neighbour)) {
          low.set(
            frame.node,
            Math.min(
              requireNumber(low, frame.node, "Low link"),
              requireNumber(order, neighbour, "Visit order"),
            ),
          );
        }
        continue;
      }

      frames.pop();

      const parent = frames[frames.length - 1];
      if (parent) {
        low.set(
          parent.node,
          Math.min(
            requireNumber(low, parent.node, "Low link"),
            requireNumber(low, frame.node, "Low link"),
          ),
        );
      }

      if (
        requireNumber(low, frame.node, "Low link") ===
        requireNumber(order, frame.node, "Visit order")
      ) {
        const members: string[] = [];
        let member: string | undefined;

        do {
          member = stack.pop();
          if (member === undefined) {
            throw new Error("Component stack emptied before its root.");
          }
          onStack.delete(member);
          members.push(member);
        } while (member !== frame.node);

        if (members.length > 1) {
          loops.push({ size: members.length, members: members.sort(compareText) });
        }
      }
    }
  }

  return loops;
}

/*
  One loop the reader can walk by hand. Breadth-first from the first member, so
  the printed cycle is the shortest one through that file; the giant components
  in real code otherwise print hundreds of paths with no way to check any of
  them.
*/
function shortestCycle(
  members: readonly string[],
  adjacency: ReadonlyMap<string, readonly string[]>,
): string[] {
  const start = members[0];
  const inside = new Set(members);
  const parent = new Map<string, string>();
  const queue = [start];
  let head = 0;
  let last: string | null = null;

  while (head < queue.length && last === null) {
    const node = queue[head];
    head += 1;

    for (const neighbour of adjacency.get(node) ?? []) {
      if (!inside.has(neighbour)) continue;

      if (neighbour === start) {
        last = node;
        break;
      }
      if (parent.has(neighbour)) continue;

      parent.set(neighbour, node);
      queue.push(neighbour);
    }
  }

  if (last === null) {
    throw new Error(
      `Loop of ${members.length} files has no cycle back to ${start}.`,
    );
  }

  const back: string[] = [];
  let node = last;
  while (node !== start) {
    back.push(node);
    const previous = parent.get(node);
    if (previous === undefined) {
      throw new Error(`Loop path from ${start} breaks at ${node}.`);
    }
    node = previous;
  }

  return [start, ...back.reverse(), start];
}

function findLoopsWithCycle(
  files: readonly string[],
  edges: readonly ParsedEdge[],
): Loop[] {
  const adjacency = adjacencyOf(edges);
  const components = findLoops(files, adjacency);

  return components
    .map(({ size, members }) => ({
      size,
      cycle: shortestCycle(members, adjacency),
    }))
    .sort(
      (left, right) =>
        right.size - left.size || compareText(left.cycle[0], right.cycle[0]),
    );
}

export function findInsights(
  files: readonly InsightFile[],
  edges: readonly ParsedEdge[],
  reached: ReadonlySet<string>,
): Insights {
  const fanIn = fanInByPath(files, edges);

  const nothingImports: string[] = [];
  let reachedCount = 0;

  for (const file of files) {
    if (requireNumber(fanIn, file.path, "Fan-in") > 0) continue;
    if (reached.has(file.path)) {
      reachedCount += 1;
      continue;
    }
    nothingImports.push(file.path);
  }

  const widelyImported = files
    .map((file) => ({
      path: file.path,
      fanIn: requireNumber(fanIn, file.path, "Fan-in"),
    }))
    .filter((file) => file.fanIn >= WIDELY_IMPORTED_MIN)
    .sort(
      (left, right) =>
        right.fanIn - left.fanIn || compareText(left.path, right.path),
    );

  const longFiles = files
    .filter((file) => file.lines > LONG_FILE_LINES)
    .map((file) => ({ path: file.path, lines: file.lines }))
    .sort(
      (left, right) =>
        right.lines - left.lines || compareText(left.path, right.path),
    );

  return {
    nothingImports: {
      paths: nothingImports.sort(compareText),
      reached: reachedCount,
    },
    loops: findLoopsWithCycle(
      files.map((file) => file.path).sort(compareText),
      edges,
    ),
    widelyImported,
    longFiles,
  };
}
