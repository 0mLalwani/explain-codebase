import dagre from "dagre";

import type { ParsedEdge } from "../parser/types";

/*
  Sizes and positions are derived from the data, never measured in the browser,
  so the same repository produces the same picture on every render.
*/

export const PANEL_VISIBLE_ROWS = 12;
export const PANEL_HEADER_HEIGHT = 34;
export const PANEL_ROW_HEIGHT = 22;

const FOLDED_BASE_HEIGHT = 40;
const FOLDED_MAX_HEIGHT = 140;
const FAN_IN_SCALE = 4;
const LABEL_CHARACTER_WIDTH = 6.2;
const NODE_PADDING = 16;
const MIN_NODE_WIDTH = 56;
const MAX_NODE_WIDTH = 200;
const MIN_PANEL_WIDTH = 220;
const MAX_PANEL_WIDTH = 360;

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export type Size = { width: number; height: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/*
  Width comes from the label so a long name does not read as an important file.
  Height carries fan-in: the more files outside depend on this module, the
  taller the box. The square root keeps the tallest few from dwarfing the rest
  while staying strictly monotonic.
*/
export function foldedSize(label: string, fanIn: number): Size {
  return {
    width: clamp(
      Math.round(label.length * LABEL_CHARACTER_WIDTH + NODE_PADDING),
      MIN_NODE_WIDTH,
      MAX_NODE_WIDTH,
    ),
    height: clamp(
      Math.round(FOLDED_BASE_HEIGHT + Math.sqrt(fanIn) * FAN_IN_SCALE),
      FOLDED_BASE_HEIGHT,
      FOLDED_MAX_HEIGHT,
    ),
  };
}

/*
  A panel shows a fixed window of rows and scrolls the rest, so its size depends
  on how many files exist only until that window is full. The file's own fan-in
  and fan-out sit at the right of each row, which is what the extra width buys.
*/
export function panelSize(
  label: string,
  fileNames: readonly string[],
): Size {
  const longest = fileNames.reduce(
    (longest, name) => Math.max(longest, name.length),
    label.length,
  );

  return {
    width: clamp(
      Math.round(longest * LABEL_CHARACTER_WIDTH + 100),
      MIN_PANEL_WIDTH,
      MAX_PANEL_WIDTH,
    ),
    height:
      PANEL_HEADER_HEIGHT +
      Math.min(fileNames.length, PANEL_VISIBLE_ROWS) * PANEL_ROW_HEIGHT +
      2,
  };
}

export type ModuleSizeNode = Size & { id: string };
export type ModulePair = { from: string; to: string };

export function modulePairs(
  fileEdges: readonly ParsedEdge[],
  owner: ReadonlyMap<string, string>,
): ModulePair[] {
  const seen = new Set<string>();
  const pairs: ModulePair[] = [];

  for (const edge of fileEdges) {
    const from = owner.get(edge.from);
    const to = owner.get(edge.to);
    if (!from || !to || from === to) continue;

    const key = `${from}\u0000${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ from, to });
  }

  pairs.sort(
    (left, right) =>
      compareText(left.from, right.from) || compareText(left.to, right.to),
  );

  return pairs;
}

/*
  dagre does the ranking. Nodes and edges are inserted in sorted order so the
  result does not depend on the order the parser happened to emit them in.
  Imports point right: the importer sits left of what it imports.
*/
export function layoutModules(
  nodes: readonly ModuleSizeNode[],
  edges: readonly ModulePair[],
): Map<string, { x: number; y: number }> {
  const graph = new dagre.graphlib.Graph();
  graph.setGraph({
    rankdir: "LR",
    // Room to read: ranks sit well apart, and nodes in the same rank get air
    // between them. The fit zooms out to compensate, which beats a huddle.
    nodesep: 40,
    edgesep: 12,
    ranksep: 120,
    marginx: 24,
    marginy: 24,
    acyclicer: "greedy",
    ranker: "network-simplex",
  });
  graph.setDefaultEdgeLabel(() => ({}));

  const sizes = new Map<string, Size>();
  for (const node of [...nodes].sort((left, right) =>
    compareText(left.id, right.id),
  )) {
    sizes.set(node.id, node);
    graph.setNode(node.id, { width: node.width, height: node.height });
  }

  const seen = new Set<string>();
  for (const edge of edges) {
    const key = `${edge.from}\u0000${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    graph.setEdge(edge.from, edge.to);
  }

  dagre.layout(graph);

  const positions = new Map<string, { x: number; y: number }>();
  for (const [id, size] of sizes) {
    const laid = graph.node(id);
    positions.set(id, {
      x: Math.round(laid.x - size.width / 2),
      y: Math.round(laid.y - size.height / 2),
    });
  }

  return positions;
}

export function boundsOf(
  nodes: readonly (Size & { id: string })[],
  positions: ReadonlyMap<string, { x: number; y: number }>,
): { x: number; y: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const position = positions.get(node.id);
    if (!position) continue;
    minX = Math.min(minX, position.x);
    minY = Math.min(minY, position.y);
    maxX = Math.max(maxX, position.x + node.width);
    maxY = Math.max(maxY, position.y + node.height);
  }

  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
