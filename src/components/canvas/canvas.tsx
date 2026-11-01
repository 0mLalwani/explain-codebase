"use client";

import {
  Background,
  BackgroundVariant,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type NodeMouseHandler,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useMemo, useRef, useState } from "react";

import type { RevealRequest, Selection } from "@/components/explorer/types";
import { deriveEdges } from "@/lib/graph/edges";
import type { FoldResult, ModuleFile } from "@/lib/graph/fold";
import { shortestUniqueLabels } from "@/lib/graph/labels";
import {
  PANEL_VISIBLE_ROWS,
  foldedSize,
  layoutModules,
  modulePairs,
  panelSize,
  type ModuleSizeNode,
  type Size,
} from "@/lib/graph/layout";
import type { ParsedEdge } from "@/lib/parser/types";

import { ModuleNode, type ModuleFlowNode } from "./module-node";

/*
  The canvas is controlled: selection, hover and which panels are open live
  above it, because the detail pane reads and writes the same state. Everything
  the canvas derives for itself is a pure function of the parsed data.
*/
export type DependencyCanvasProps = {
  repoName: string;
  edges: readonly ParsedEdge[];
  folded: FoldResult;
  selection: Selection | null;
  hover: Selection | null;
  openModules: readonly string[];
  reveal: RevealRequest | null;
  /** Files in the rail's chosen category. Null means no category is on. */
  matching: ReadonlySet<string> | null;
  onSelect: (selection: Selection | null) => void;
  onHover: (target: Selection | null) => void;
  onOpenModule: (id: string) => void;
  onCloseModule: (id: string) => void;
};

const nodeTypes = { module: ModuleNode } satisfies NodeTypes;

const EDGE_GREY = "var(--edge)";
const EDGE_INCOMING = "var(--incoming)";
const EDGE_OUTGOING = "var(--outgoing)";

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

function Canvas({
  repoName,
  edges,
  folded,
  selection,
  hover,
  openModules,
  reveal,
  matching,
  onSelect,
  onHover,
  onOpenModule,
  onCloseModule,
}: DependencyCanvasProps) {
  // Which rows each open panel's scroll window currently shows.
  const [scrolledVisible, setScrolledVisible] = useState<
    Record<string, readonly string[]>
  >({});
  // True while a pan or zoom is in flight. A ref, so it never re-renders.
  const moving = useRef(false);

  const labels = useMemo(
    () =>
      shortestUniqueLabels(
        folded.modules.map((module) => module.id),
        repoName,
      ),
    [folded, repoName],
  );

  const open = useMemo(() => new Set(openModules), [openModules]);

  // Every file in a module, in row order: the ones most depended on first, so
  // scrolling starts with the rows worth looking at.
  const filesByModule = useMemo(() => {
    const rows = new Map<string, ModuleFile[]>();

    for (const entry of folded.modules) {
      rows.set(
        entry.id,
        [...entry.files].sort(
          (left, right) =>
            right.externalFanIn - left.externalFanIn ||
            compareText(left.path, right.path),
        ),
      );
    }

    return rows;
  }, [folded]);

  // How many of each module's files are in the chosen category. Null when no
  // category is on, which is not the same as a category matching nothing.
  const moduleMatches = useMemo(() => {
    if (matching === null) return null;

    const counts = new Map<string, number>();
    for (const entry of folded.modules) {
      let count = 0;
      for (const file of entry.files) {
        if (matching.has(file.path)) count += 1;
      }
      counts.set(entry.id, count);
    }

    return counts;
  }, [folded, matching]);

  // Until a panel has reported its scroll window, the top of its list is the
  // honest assumption. Panels report on every scroll from then on.
  const visibleSets = useMemo(() => {
    const sets = new Map<string, ReadonlySet<string>>();

    for (const id of openModules) {
      const paths =
        scrolledVisible[id] ??
        (filesByModule.get(id) ?? [])
          .slice(0, PANEL_VISIBLE_ROWS)
          .map((file) => file.path);
      sets.set(id, new Set(paths));
    }

    return sets;
  }, [openModules, scrolledVisible, filesByModule]);

  const sizes = useMemo(() => {
    const map = new Map<string, Size>();

    for (const entry of folded.modules) {
      const label = labels.get(entry.id) ?? entry.id;
      const names = (filesByModule.get(entry.id) ?? []).map(
        (file) => file.name,
      );

      map.set(
        entry.id,
        open.has(entry.id)
          ? panelSize(label, names)
          : foldedSize(label, entry.fanIn),
      );
    }

    return map;
  }, [folded, labels, filesByModule, open]);

  const layoutNodes = useMemo<ModuleSizeNode[]>(
    () =>
      folded.modules.map((entry) => ({
        id: entry.id,
        ...(sizes.get(entry.id) ?? { width: 0, height: 0 }),
      })),
    [folded, sizes],
  );

  const pairs = useMemo(
    () => modulePairs(edges, folded.owner),
    [edges, folded],
  );

  const positions = useMemo(
    () => layoutModules(layoutNodes, pairs),
    [layoutNodes, pairs],
  );

  /*
    Opening or closing a panel leaves the viewport exactly where the user put
    it. The panel's contents scroll themselves; the map never re-fits and never
    throws away a zoom the user chose.
  */

  // A closed panel's reported window is no use when it opens again. Clearing
  // it on close keeps a reopened panel from drawing last time's rows.
  const handleCloseModule = useCallback(
    (id: string) => {
      setScrolledVisible((previous) => {
        if (!(id in previous)) return previous;
        const next = { ...previous };
        delete next[id];
        return next;
      });
      onCloseModule(id);
    },
    [onCloseModule],
  );

  // A panel reports the rows inside its scroll window. Comparing the arrays
  // keeps a scroll that did not change the window from re-deriving every edge.
  const handleVisibleFilesChange = useCallback(
    (id: string, paths: string[]) => {
      setScrolledVisible((previous) => {
        const current = previous[id];
        if (
          current &&
          current.length === paths.length &&
          current.every((path, index) => path === paths[index])
        ) {
          return previous;
        }
        return { ...previous, [id]: paths };
      });
    },
    [],
  );

  const handleNodeClick: NodeMouseHandler<ModuleFlowNode> = useCallback(
    (_event, node) => {
      // Clicking a node selects it, and a folded node also opens. The spec
      // makes nodes selectable the same way rows are, and a click is the only
      // affordance a folded node offers.
      onSelect({ kind: "module", id: node.id });
      if (!open.has(node.id)) onOpenModule(node.id);
    },
    [onSelect, open, onOpenModule],
  );

  const handleSelectFile = useCallback(
    (path: string) => onSelect({ kind: "file", path }),
    [onSelect],
  );

  const handleHoverModule = useCallback(
    (id: string | null) => {
      // Panning slides nodes under a still cursor, which fires enter/leave
      // continuously. Hover must not chase the pointer mid-move or every
      // panel re-renders on every frame of the drag.
      if (moving.current) return;
      onHover(id === null ? null : { kind: "module", id });
    },
    [onHover],
  );

  const handleHoverFile = useCallback(
    (path: string | null) => {
      if (moving.current) return;
      onHover(path === null ? null : { kind: "file", path });
    },
    [onHover],
  );

  // The pane points at a file; its module is what the canvas can light up.
  const hoveredModuleId = useMemo(() => {
    if (!hover) return null;
    return hover.kind === "module"
      ? hover.id
      : (folded.owner.get(hover.path) ?? null);
  }, [hover, folded]);

  const hoveredFilePath = hover?.kind === "file" ? hover.path : null;

  const focus = useMemo(() => {
    if (!selection) return null;

    const keptModules = new Set<string>();
    const keptFiles = new Set<string>();

    if (selection.kind === "module") {
      keptModules.add(selection.id);
      const selected = folded.modules.find(
        (entry) => entry.id === selection.id,
      );
      for (const file of selected?.files ?? []) keptFiles.add(file.path);
    } else {
      keptFiles.add(selection.path);
      const moduleId = folded.owner.get(selection.path);
      if (moduleId) keptModules.add(moduleId);
    }

    for (const edge of edges) {
      const from = folded.owner.get(edge.from);
      const to = folded.owner.get(edge.to);
      if (!from || !to) continue;

      const touches =
        selection.kind === "module"
          ? from === selection.id || to === selection.id
          : edge.from === selection.path || edge.to === selection.path;

      if (!touches) continue;

      keptModules.add(from);
      keptModules.add(to);
      keptFiles.add(edge.from);
      keptFiles.add(edge.to);
    }

    return { keptModules, keptFiles };
  }, [selection, folded, edges]);

  const derivedEdges = useMemo(
    () =>
      deriveEdges({
        fileEdges: edges,
        owner: folded.owner,
        open,
        visibleFiles: visibleSets,
      }),
    [edges, folded, open, visibleSets],
  );

  const flowEdges = useMemo<Edge[]>(
    () =>
      derivedEdges.map((edge) => {
        const incoming = selection
          ? selection.kind === "module"
            ? edge.to === selection.id
            : edge.toFile === selection.path
          : false;
        const outgoing = selection
          ? selection.kind === "module"
            ? edge.from === selection.id
            : edge.fromFile === selection.path
          : false;
        // A line whose ends include a module the category never reaches is
        // outside the category too, so it fades with the node it touches.
        const outsideCategory =
          moduleMatches !== null &&
          ((moduleMatches.get(edge.from) ?? 0) === 0 ||
            (moduleMatches.get(edge.to) ?? 0) === 0);
        const dimmed =
          outsideCategory || (selection !== null && !incoming && !outgoing);
        const stroke = dimmed
          ? EDGE_GREY
          : incoming
            ? EDGE_INCOMING
            : outgoing
              ? EDGE_OUTGOING
              : EDGE_GREY;

        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          sourceHandle: edge.sourceHandle,
          targetHandle: edge.targetHandle,
          // A bezier leaves a handle horizontally and eases into the next
          // rank, so crossing lines read as curves rather than tight elbows.
          type: "default",
          pathOptions: { curvature: 0.35 },
          selectable: false,
          focusable: false,
          style: {
            stroke,
            strokeWidth: 1,
            opacity: dimmed ? 0.2 : 0.9,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: stroke,
            width: 12,
            height: 12,
          },
        };
      }),
    [derivedEdges, selection, moduleMatches],
  );

  const flowNodes = useMemo<ModuleFlowNode[]>(
    () =>
      folded.modules.map((entry) => {
        const size = sizes.get(entry.id) ?? { width: 0, height: 0 };
        const rows = filesByModule.get(entry.id) ?? [];
        const matchedCount =
          moduleMatches === null ? null : (moduleMatches.get(entry.id) ?? 0);

        return {
          id: entry.id,
          type: "module",
          position: positions.get(entry.id) ?? { x: 0, y: 0 },
          width: size.width,
          height: size.height,
          style: { width: size.width, height: size.height },
          draggable: false,
          selectable: false,
          data: {
            module: entry,
            label: labels.get(entry.id) ?? entry.id,
            open: open.has(entry.id),
            files: rows,
            selected: selection?.kind === "module" && selection.id === entry.id,
            hovered: hoveredModuleId === entry.id,
            dimmed:
              (focus ? !focus.keptModules.has(entry.id) : false) ||
              matchedCount === 0,
            highlightedFiles: focus ? focus.keptFiles : null,
            matchedFiles: matching,
            matchedCount,
            selectedFile:
              selection?.kind === "file" ? selection.path : null,
            hoveredFile:
              hoveredModuleId === entry.id ? hoveredFilePath : null,
            reveal,
            onClose: handleCloseModule,
            onSelectFile: handleSelectFile,
            onVisibleFilesChange: handleVisibleFilesChange,
            onHoverModule: handleHoverModule,
            onHoverFile: handleHoverFile,
          },
        };
      }),
    [
      folded,
      sizes,
      positions,
      filesByModule,
      labels,
      open,
      selection,
      hoveredModuleId,
      hoveredFilePath,
      reveal,
      focus,
      moduleMatches,
      matching,
      handleCloseModule,
      handleSelectFile,
      handleVisibleFilesChange,
      handleHoverModule,
      handleHoverFile,
    ],
  );

  return (
    <ReactFlow
      nodes={flowNodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onNodeClick={handleNodeClick}
      onPaneClick={() => onSelect(null)}
      onMoveStart={() => {
        moving.current = true;
        // A highlight left over from before the drag would stick until the
        // pointer moves again.
        onHover(null);
      }}
      onMoveEnd={() => {
        moving.current = false;
      }}
      fitView
      fitViewOptions={{ padding: 0.08 }}
      minZoom={0.12}
      maxZoom={1.6}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      style={{ background: "var(--surface)" }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={18}
        size={1}
        color="var(--border)"
      />
    </ReactFlow>
  );
}

export function DependencyCanvas(props: DependencyCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
