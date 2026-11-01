"use client";

import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { RevealRequest } from "@/components/explorer/types";
import {
  FOLDED_SOURCE_HANDLE,
  FOLDED_TARGET_HANDLE,
  rowHandle,
} from "@/lib/graph/edges";
import type { Module, ModuleFile } from "@/lib/graph/fold";
import {
  PANEL_ROW_HEIGHT,
  PANEL_VISIBLE_ROWS,
} from "@/lib/graph/layout";

export type ModuleNodeData = {
  module: Module;
  label: string;
  open: boolean;
  /** Every file in the module, already in row order. */
  files: ModuleFile[];
  selected: boolean;
  /** The pane is pointing at this module, or at a file inside it. */
  hovered: boolean;
  dimmed: boolean;
  /** Null means nothing is dimmed. Rows outside this set fade. */
  highlightedFiles: ReadonlySet<string> | null;
  /** Files in the rail's chosen category. Null means no category is on. */
  matchedFiles: ReadonlySet<string> | null;
  /** How many of this module's files are in that category; null when none is on. */
  matchedCount: number | null;
  selectedFile: string | null;
  /** The file the pane is pointing at directly, if any. */
  hoveredFile: string | null;
  reveal: RevealRequest | null;
  onClose: (id: string) => void;
  onSelectFile: (path: string) => void;
  onVisibleFilesChange: (moduleId: string, paths: string[]) => void;
  onHoverModule: (id: string | null) => void;
  onHoverFile: (path: string | null) => void;
};

export type ModuleFlowNode = Node<ModuleNodeData, "module">;

// Handles are attachment points, not controls: they must exist for every row
// an edge can land on, but they should not draw attention.
const HANDLE_CLASS =
  "!h-1 !w-1 !min-h-0 !min-w-0 !border-0 !bg-transparent !opacity-0";

function Frame({
  selected,
  hovered,
  dimmed,
  onMouseEnter,
  onMouseLeave,
  children,
}: {
  selected: boolean;
  hovered: boolean;
  dimmed: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  children: ReactNode;
}) {
  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`flex h-full w-full flex-col overflow-hidden rounded-sm border bg-surface ${
        selected
          ? "border-accent"
          : hovered
            ? "border-accent/60"
            : "border-border"
      } ${hovered ? "ring-1 ring-inset ring-accent/40" : ""} ${
        dimmed ? "opacity-30" : ""
      }`}
    >
      {children}
    </div>
  );
}

function FoldedNode({ data }: { data: ModuleNodeData }) {
  return (
    <Frame
      selected={data.selected}
      hovered={data.hovered}
      dimmed={data.dimmed}
      onMouseEnter={() => data.onHoverModule(data.module.id)}
      onMouseLeave={() => data.onHoverModule(null)}
    >
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-0.5 px-2">
        <span
          className="truncate font-mono text-[11px] leading-tight"
          title={data.module.id}
        >
          {data.label}
        </span>
        <span className="font-mono text-[10px] leading-tight text-muted-foreground">
          {data.module.files.length} files
        </span>
      </div>

      <Handle
        id={FOLDED_TARGET_HANDLE}
        type="target"
        position={Position.Left}
        className={HANDLE_CLASS}
        isConnectable={false}
      />
      <Handle
        id={FOLDED_SOURCE_HANDLE}
        type="source"
        position={Position.Right}
        className={HANDLE_CLASS}
        isConnectable={false}
      />
    </Frame>
  );
}

const OVERSCAN = 2;

function OpenPanel({ data }: { data: ModuleNodeData }) {
  const {
    module: entry,
    highlightedFiles,
    matchedFiles,
    matchedCount,
    reveal,
    files,
    onVisibleFilesChange,
  } = data;
  const listRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const lastReport = useRef<string>("");
  const lastReveal = useRef(0);
  const updateNodeInternals = useUpdateNodeInternals();

  const [rowWindow, setRowWindow] = useState(() => ({
    start: 0,
    end: Math.min(files.length, PANEL_VISIBLE_ROWS + OVERSCAN),
  }));

  /*
    The list scrolls instead of being cut off, so which files are on screen is
    a scroll position rather than a slice. Only rows near the viewport exist in
    the DOM, which keeps their handle count small, and the canvas is told which
    rows are actually visible so it can draw only their edges.
  */
  const sync = useCallback(() => {
    const list = listRef.current;
    if (!list || files.length === 0) return;

    const first = Math.floor(list.scrollTop / PANEL_ROW_HEIGHT);
    const last = Math.min(
      files.length - 1,
      Math.ceil((list.scrollTop + list.clientHeight) / PANEL_ROW_HEIGHT) - 1,
    );

    const start = Math.max(0, first - OVERSCAN);
    const end = Math.min(files.length, last + 1 + OVERSCAN);
    setRowWindow((previous) =>
      previous.start === start && previous.end === end
        ? previous
        : { start, end },
    );

    const paths = files.slice(first, last + 1).map((file) => file.path);
    const key = paths.join("\n");
    if (key !== lastReport.current) {
      lastReport.current = key;
      onVisibleFilesChange(entry.id, paths);
    }
  }, [files, onVisibleFilesChange, entry.id]);

  const handleScroll = () => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      sync();
    });
  };

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  /*
    A path clicked in the pane names a row that may be below the panel's scroll
    window. Reveal it once per request; the scroll handler takes over from
    there, so the row is selected, visible, and its edges are drawn.
  */
  useEffect(() => {
    if (!reveal || reveal.nonce === lastReveal.current) return;

    const index = files.findIndex((file) => file.path === reveal.path);
    if (index === -1) return;

    lastReveal.current = reveal.nonce;
    const list = listRef.current;
    if (!list) return;

    list.scrollTop = Math.max(
      0,
      index * PANEL_ROW_HEIGHT - PANEL_ROW_HEIGHT,
    );
    sync();
  }, [reveal, files, sync]);

  // Handles moved because the list scrolled; edges have to be re-anchored.
  useEffect(() => {
    updateNodeInternals(entry.id);
  }, [rowWindow, entry.id, updateNodeInternals]);

  return (
    <Frame
      selected={data.selected}
      hovered={data.hovered}
      dimmed={data.dimmed}
      onMouseEnter={() => data.onHoverModule(entry.id)}
      onMouseLeave={() => data.onHoverModule(null)}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          data.onClose(entry.id);
        }}
        title={`Close ${data.label}`}
        className="flex h-8.5 shrink-0 items-center gap-1.5 border-b border-border px-2 text-left hover:bg-surface-muted"
      >
        <span className="truncate font-mono text-[11px] font-semibold">
          {data.label}
        </span>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          {matchedCount === null
            ? `${entry.files.length} files`
            : `${matchedCount}/${entry.files.length} files`}
        </span>
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">
          in {entry.fanIn} · out {entry.fanOut}
        </span>
      </button>

      <div
        ref={listRef}
        role="list"
        onScroll={handleScroll}
        // React Flow checks for this class and leaves the wheel alone, so the
        // list scrolls instead of the canvas zooming under it.
        className="nowheel min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] scrollbar-thin"
      >
        <div
          style={{ height: files.length * PANEL_ROW_HEIGHT }}
          className="relative"
        >
          {files
            .slice(rowWindow.start, rowWindow.end)
            .map((file, offset) => {
              // A panel with no matched file fades as a whole, so its rows do
              // not need to fade twice and disappear.
              const rowDimmed =
                (highlightedFiles !== null &&
                  !highlightedFiles.has(file.path)) ||
                (matchedCount !== 0 &&
                  matchedFiles !== null &&
                  !matchedFiles.has(file.path));
              const rowSelected = data.selectedFile === file.path;
              const rowHovered = data.hoveredFile === file.path;
              const index = rowWindow.start + offset;

              return (
                <div
                  key={file.path}
                  role="listitem"
                  className="absolute left-0 right-0"
                  style={{
                    top: index * PANEL_ROW_HEIGHT,
                    height: PANEL_ROW_HEIGHT,
                  }}
                >
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      data.onSelectFile(file.path);
                    }}
                    onMouseEnter={() => data.onHoverFile(file.path)}
                    onMouseLeave={() => data.onHoverModule(entry.id)}
                    title={file.path}
                    className={`flex h-full w-full items-center gap-2 border-l-2 px-2 text-left ${
                      rowSelected
                        ? "border-accent bg-surface-muted"
                        : rowHovered
                          ? "border-accent/60 bg-accent/10"
                          : "border-transparent hover:bg-surface-muted"
                    } ${rowDimmed ? "opacity-30" : ""}`}
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-[10px]">
                      {file.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                      {file.externalFanIn} in · {file.externalFanOut} out
                    </span>
                  </button>

                  <Handle
                    id={rowHandle(file.path, "target")}
                    type="target"
                    position={Position.Left}
                    className={HANDLE_CLASS}
                    isConnectable={false}
                  />
                  <Handle
                    id={rowHandle(file.path, "source")}
                    type="source"
                    position={Position.Right}
                    className={HANDLE_CLASS}
                    isConnectable={false}
                  />
                </div>
              );
            })}
        </div>
      </div>
    </Frame>
  );
}

function ModuleNodeView(props: NodeProps<ModuleFlowNode>) {
  return props.data.open ? (
    <OpenPanel data={props.data} />
  ) : (
    <FoldedNode data={props.data} />
  );
}

/*
  A new data object is built for every node on every canvas render. Comparing
  the fields that actually draw something means hovering one panel or row
  re-renders that node, not all of them. Position and size are applied by React
  Flow's wrapper, so they are not part of this comparison.
*/
function sameData(previous: ModuleNodeData, next: ModuleNodeData): boolean {
  return (
    previous.module === next.module &&
    previous.label === next.label &&
    previous.open === next.open &&
    previous.files === next.files &&
    previous.selected === next.selected &&
    previous.hovered === next.hovered &&
    previous.dimmed === next.dimmed &&
    previous.highlightedFiles === next.highlightedFiles &&
    previous.matchedFiles === next.matchedFiles &&
    previous.matchedCount === next.matchedCount &&
    previous.selectedFile === next.selectedFile &&
    previous.hoveredFile === next.hoveredFile &&
    previous.reveal === next.reveal &&
    previous.onClose === next.onClose &&
    previous.onSelectFile === next.onSelectFile &&
    previous.onVisibleFilesChange === next.onVisibleFilesChange &&
    previous.onHoverModule === next.onHoverModule &&
    previous.onHoverFile === next.onHoverFile
  );
}

export const ModuleNode = memo(
  ModuleNodeView,
  (previous, next) => sameData(previous.data, next.data),
);
