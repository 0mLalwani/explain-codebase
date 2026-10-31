import type { ParsedEdge } from "../parser/types";

/*
  File edges are the truth; this only decides where their ends land. A folded
  module has one handle per side, an open panel has a handle per file row, and a
  row that has scrolled out of the panel draws nothing: the edge appears when
  the file does.
*/

export const FOLDED_SOURCE_HANDLE = "module-source";
export const FOLDED_TARGET_HANDLE = "module-target";

export function rowHandle(
  path: string,
  side: "source" | "target",
): string {
  return `row-${side}:${path}`;
}

export type DerivedEdge = {
  id: string;
  /** Module ids. */
  from: string;
  to: string;
  /** The file on each side that this edge actually connects. */
  fromFile: string;
  toFile: string;
  sourceHandle: string;
  targetHandle: string;
};

export type DeriveEdgesOptions = {
  fileEdges: readonly ParsedEdge[];
  owner: ReadonlyMap<string, string>;
  open: ReadonlySet<string>;
  /** Files currently inside an open panel's scroll window. */
  visibleFiles: ReadonlyMap<string, ReadonlySet<string>>;
};

export function deriveEdges({
  fileEdges,
  owner,
  open,
  visibleFiles,
}: DeriveEdgesOptions): DerivedEdge[] {
  const seen = new Set<string>();
  const derived: DerivedEdge[] = [];

  for (const edge of fileEdges) {
    const from = owner.get(edge.from);
    const to = owner.get(edge.to);

    if (!from || !to) {
      throw new Error(
        `Edge ${edge.from} -> ${edge.to} does not start and end in a module.`,
      );
    }
    if (from === to) continue;

    // An open panel only shows edges for rows you can currently see. Scrolling
    // to a file is what brings its edges onto the canvas.
    if (open.has(from) && !visibleFiles.get(from)?.has(edge.from)) continue;
    if (open.has(to) && !visibleFiles.get(to)?.has(edge.to)) continue;

    const fromHandle = open.has(from)
      ? rowHandle(edge.from, "source")
      : FOLDED_SOURCE_HANDLE;
    const toHandle = open.has(to)
      ? rowHandle(edge.to, "target")
      : FOLDED_TARGET_HANDLE;

    // Folded-to-folded collapses to one line per pair; opening either side
    // gives each visible file its own line. Identical ends never double up.
    const id = `${from}:${fromHandle}->${to}:${toHandle}`;
    if (seen.has(id)) continue;
    seen.add(id);

    derived.push({
      id,
      from,
      to,
      fromFile: edge.from,
      toFile: edge.to,
      sourceHandle: fromHandle,
      targetHandle: toHandle,
    });
  }

  derived.sort((left, right) => (left.id < right.id ? -1 : 1));

  return derived;
}
