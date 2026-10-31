"use client";

import {
  Background,
  BackgroundVariant,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type NodeMouseHandler,
  type NodeTypes,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { deriveEdges } from "@/lib/graph/edges";
import {
  foldModules,
  type ModuleFile,
  type SourceFile,
} from "@/lib/graph/fold";
import { shortestUniqueLabels } from "@/lib/graph/labels";
import {
  PANEL_VISIBLE_ROWS,
  boundsOf,
  foldedSize,
  layoutModules,
  modulePairs,
  panelSize,
  type ModuleSizeNode,
  type Size,
} from "@/lib/graph/layout";
import type { ParsedEdge } from "@/lib/parser/types";

import { ModuleNode, type ModuleFlowNode } from "./module-node";

export type PreviewCanvasProps = {
  repoName: string;
  files: readonly SourceFile[];
  edges: readonly ParsedEdge[];
};

type Selection =
  | { kind: "module"; id: string }
  | { kind: "file"; moduleId: string; path: string };

const nodeTypes = { module: ModuleNode } satisfies NodeTypes;

const EDGE_GREY = "var(--edge)";
const EDGE_INCOMING = "var(--incoming)";
const EDGE_OUTGOING = "var(--outgoing)";

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

function Canvas({ repoName, files, edges }: PreviewCanvasProps) {
  const [openModules, setOpenModules] = useState<readonly string[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Which rows each open panel's scroll window currently shows.
  const [scrolledVisible, setScrolledVisible] = useState<
    Record<string, readonly string[]>
  >({});

  const folded = useMemo(() => foldModules(files, edges), [files, edges]);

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

  const bounds = useMemo(
    () => boundsOf(layoutNodes, positions),
    [layoutNodes, positions],
  );

  const { fitBounds, getViewport, getZoom, setViewport } = useReactFlow();

  // Opening may zoom out; it may never zoom in. The fit runs after the layout
  // with the new panel is committed, and is undone if it would have moved
  // closer than the viewport the user was already looking at.
  const fitAfterOpen = useRef(false);
  const viewportBeforeOpen = useRef<Viewport | null>(null);

  const openModule = useCallback(
    (id: string) => {
      viewportBeforeOpen.current = getViewport();
      fitAfterOpen.current = true;
      setOpenModules((previous) =>
        previous.includes(id) ? previous : [...previous, id],
      );
    },
    [getViewport],
  );

  useEffect(() => {
    if (!fitAfterOpen.current || !viewportBeforeOpen.current) return;

    fitAfterOpen.current = false;
    const before = viewportBeforeOpen.current;
    viewportBeforeOpen.current = null;

    void fitBounds(bounds, { padding: 0.08 }).then(() => {
      if (getZoom() >= before.zoom) setViewport(before);
    });
  }, [openModules, bounds, fitBounds, getZoom, setViewport]);

  const closeModule = useCallback((id: string) => {
    setOpenModules((previous) => previous.filter((item) => item !== id));
    setScrolledVisible((previous) => {
      if (!(id in previous)) return previous;
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setSelection((previous) =>
      previous?.kind === "module" && previous.id === id ? null : previous,
    );
  }, []);
  // Closing returns the layout to exactly the picture before opening, so the
  // viewport is left where it was rather than fitted again.

  const selectFile = useCallback((moduleId: string, path: string) => {
    setSelection({ kind: "file", moduleId, path });
  }, []);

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
      setSelection({ kind: "module", id: node.id });
      if (!open.has(node.id)) openModule(node.id);
    },
    [open, openModule],
  );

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
      keptModules.add(selection.moduleId);
      keptFiles.add(selection.path);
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
        const dimmed = selection !== null && !incoming && !outgoing;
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
          type: "smoothstep",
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
    [derivedEdges, selection],
  );

  const flowNodes = useMemo<ModuleFlowNode[]>(
    () =>
      folded.modules.map((entry) => {
        const size = sizes.get(entry.id) ?? { width: 0, height: 0 };
        const rows = filesByModule.get(entry.id) ?? [];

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
            dimmed: focus ? !focus.keptModules.has(entry.id) : false,
            highlightedFiles: focus ? focus.keptFiles : null,
            selectedFile:
              selection?.kind === "file" ? selection.path : null,
            onClose: closeModule,
            onSelectFile: selectFile,
            onVisibleFilesChange: handleVisibleFilesChange,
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
      focus,
      closeModule,
      selectFile,
      handleVisibleFilesChange,
    ],
  );

  return (
    <ReactFlow
      nodes={flowNodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onNodeClick={handleNodeClick}
      onPaneClick={() => setSelection(null)}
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

export function PreviewCanvas(props: PreviewCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
