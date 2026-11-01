"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";

import { KindSwatch } from "@/components/kind-swatch";
import { describeFile, summariseRepository } from "@/lib/graph/details";
import { countByFileKind, fileKindOf } from "@/lib/graph/fileKinds";
import type { FoldResult, SourceFile } from "@/lib/graph/fold";
import {
  INSIGHT_SENTENCES,
  findInsights,
  type Loop,
} from "@/lib/graph/insights";
import { reachedWithoutImport } from "@/lib/graph/reached";
import { countByRole } from "@/lib/graph/roles";
import {
  WALK_DEPTH,
  walkEdges,
  type WalkDirection,
  type WalkResult,
} from "@/lib/graph/walk";
import type { ParsedEdge, ParsedRole, ParsedRoute } from "@/lib/parser/types";
import { frameworkLabel, roleLabel } from "@/lib/roles/taxonomy";

import type { PaneTab, Selection } from "./types";

export type DetailPaneProps = {
  repoName: string;
  framework: string;
  files: readonly SourceFile[];
  edges: readonly ParsedEdge[];
  roles: readonly ParsedRole[];
  routes: readonly ParsedRoute[];
  folded: FoldResult;
  selection: Selection | null;
  hover: Selection | null;
  tab: PaneTab;
  onTabChange: (tab: PaneTab) => void;
  onSelectFile: (path: string) => void;
  onHover: (target: Selection | null) => void;
};

type RowHandlers = Pick<
  DetailPaneProps,
  "folded" | "hover" | "onSelectFile" | "onHover"
>;

const TABS: readonly { id: PaneTab; label: string }[] = [
  { id: "structure", label: "Structure" },
  { id: "routes", label: "Routes" },
  { id: "explanation", label: "Explanation" },
];

/*
  The two walks are the same arithmetic pointed in opposite directions, so the
  labels for them live together. A change to one file reaches the files that
  import it; what it needs is the files it imports.
*/
const WALKS: Record<
  WalkDirection,
  { label: string; sentence: string; empty: string }
> = {
  in: {
    label: "Blast radius",
    sentence: "Files that import this one, directly or one step further out.",
    empty: `Nothing imports this file within ${WALK_DEPTH} levels.`,
  },
  out: {
    label: "Dependency chain",
    sentence: "Files this one imports, directly or one step further out.",
    empty: `This file imports nothing within ${WALK_DEPTH} levels.`,
  },
};

/*
  A path row is the pane's only navigation: click it to select the file on the
  map, hover it to light the file up there. A module hover from the map lights
  every row that belongs to that module.
*/
function highlights(
  hover: Selection | null,
  folded: FoldResult,
  path: string,
): boolean {
  if (!hover) return false;
  return hover.kind === "file"
    ? hover.path === path
    : folded.owner.get(path) === hover.id;
}

function PathRow({
  path,
  count,
  highlighted,
  onSelectFile,
  onHover,
}: {
  path: string;
  count?: number;
  highlighted: boolean;
  onSelectFile: (path: string) => void;
  onHover: (target: Selection | null) => void;
}) {
  return (
    <li>
      <button
        type="button"
        title={path}
        onClick={() => onSelectFile(path)}
        onMouseEnter={() => onHover({ kind: "file", path })}
        onMouseLeave={() => onHover(null)}
        className={`flex w-full items-baseline gap-2 px-3 py-1 text-left ${
          highlighted ? "bg-accent/10" : "hover:bg-surface-muted"
        }`}
      >
        <span className="min-w-0 flex-1 truncate font-mono text-[10px] leading-snug">
          {path}
        </span>
        {count !== undefined && (
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
            {count}
          </span>
        )}
      </button>
    </li>
  );
}

function PathRows({ paths, ...handlers }: RowHandlers & { paths: readonly string[] }) {
  return (
    <ul>
      {paths.map((path) => (
        <PathRow
          key={path}
          path={path}
          highlighted={highlights(handlers.hover, handlers.folded, path)}
          onSelectFile={handlers.onSelectFile}
          onHover={handlers.onHover}
        />
      ))}
    </ul>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border py-2">
      <h3 className="flex items-baseline justify-between px-3 pb-1 text-[10px] font-semibold text-muted-foreground">
        <span>{title}</span>
        {count !== undefined && (
          <span className="font-mono tabular-nums">{count}</span>
        )}
      </h3>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return (
    <p className="px-3 py-1 text-[10px] text-muted-foreground">{children}</p>
  );
}

function WalkButton({
  direction,
  active,
  onChoose,
}: {
  direction: WalkDirection;
  active: WalkDirection | null;
  onChoose: (direction: WalkDirection) => void;
}) {
  const selected = active === direction;

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onChoose(direction)}
      className={`border px-1.5 py-0.5 font-mono text-[10px] ${
        selected
          ? "border-accent bg-accent/10"
          : "border-border text-muted-foreground hover:border-accent/60 hover:text-foreground"
      }`}
    >
      {WALKS[direction].label}
    </button>
  );
}

function WalkSection({
  walk,
  handlers,
}: {
  walk: WalkResult;
  handlers: RowHandlers;
}) {
  const wording = WALKS[walk.direction];

  return (
    <Section title={wording.label} count={walk.total}>
      <p className="px-3 pb-1 text-[10px] leading-snug text-muted-foreground">
        {wording.sentence}
      </p>
      {walk.total === 0 ? (
        <EmptyLine>{wording.empty}</EmptyLine>
      ) : (
        walk.levels.map((level) => (
          <div key={level.depth}>
            <h4 className="flex items-baseline justify-between px-3 pb-0.5 pt-1 font-mono text-[10px] text-muted-foreground">
              <span>{level.depth === 1 ? "direct" : `level ${level.depth}`}</span>
              <span className="tabular-nums">{level.paths.length}</span>
            </h4>
            <PathRows paths={level.paths} {...handlers} />
          </div>
        ))
      )}
    </Section>
  );
}

function RepositoryStructure({
  repoName,
  framework,
  files,
  edges,
  roles,
  routes,
  folded,
  hover,
  onSelectFile,
  onHover,
  insightsOpen,
  onToggleInsights,
}: Pick<
  DetailPaneProps,
  | "repoName"
  | "framework"
  | "files"
  | "edges"
  | "roles"
  | "routes"
  | "folded"
  | "hover"
  | "onSelectFile"
  | "onHover"
> & {
  insightsOpen: boolean;
  onToggleInsights: () => void;
}) {
  const summary = useMemo(
    () => summariseRepository(files, edges),
    [files, edges],
  );

  const unidentified = useMemo(
    () => countByRole(files, roles, framework).unidentified,
    [files, roles, framework],
  );

  const handlers: RowHandlers = { folded, hover, onSelectFile, onHover };

  return (
    <div>
      <header className="px-3 py-2">
        <h2 className="break-all font-mono text-[11px] font-semibold">
          {repoName}
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
          Framework: {frameworkLabel(framework)}
        </p>
      </header>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-border px-3 py-2 font-mono text-[10px]">
        <dt className="text-muted-foreground">Files</dt>
        <dd className="text-right tabular-nums">{summary.fileCount}</dd>

        <dt className="text-muted-foreground">Imports</dt>
        <dd className="text-right tabular-nums">{summary.importCount}</dd>

        <dt
          className="text-muted-foreground"
          title="Routes whose method and full pattern both came from the code."
        >
          Routes
        </dt>
        <dd className="text-right tabular-nums">{routes.length}</dd>

        <dt
          className="text-muted-foreground"
          title="Files no framework adapter identified."
        >
          No role
        </dt>
        <dd className="text-right tabular-nums">
          {unidentified} of {summary.fileCount}
        </dd>
      </dl>

      <Section title="Most depended on">
        {summary.mostDependedOn.length === 0 ? (
          <EmptyLine>Nothing is imported yet.</EmptyLine>
        ) : (
          <ul>
            {summary.mostDependedOn.map((file) => (
              <PathRow
                key={file.path}
                path={file.path}
                count={file.fanIn}
                highlighted={highlights(hover, folded, file.path)}
                onSelectFile={onSelectFile}
                onHover={onHover}
              />
            ))}
          </ul>
        )}
      </Section>

      <InsightsPanel
        files={files}
        edges={edges}
        handlers={handlers}
        open={insightsOpen}
        onToggle={onToggleInsights}
      />
    </div>
  );
}

function InsightBlock({
  title,
  count,
  sentence,
  children,
}: {
  title: string;
  count: number;
  sentence: string;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-border pt-2">
      <h4 className="flex items-baseline justify-between px-3 text-[10px] font-semibold text-muted-foreground">
        <span>{title}</span>
        <span className="font-mono tabular-nums">{count}</span>
      </h4>
      <p className="px-3 pb-1 pt-0.5 text-[10px] leading-snug text-muted-foreground">
        {sentence}
      </p>
      {children}
    </div>
  );
}

/*
  A loop is printed as one cycle through it rather than as its whole membership:
  a real repository has loops of hundreds of files, and a list of hundreds of
  paths is not something anyone can walk. Every step printed here is an edge the
  parser resolved, and clicking a step opens that file.
*/
function LoopRow({
  loop,
  handlers,
}: {
  loop: Loop;
  handlers: RowHandlers;
}) {
  const members = new Set(loop.cycle.slice(0, -1));

  return (
    <li className="px-3 py-1">
      <div className="flex items-baseline justify-between gap-2 font-mono text-[10px] text-muted-foreground">
        <span>{loop.size} files in the loop</span>
        <span>cycle of {loop.cycle.length - 1}</span>
      </div>
      <p className="break-all font-mono text-[10px] leading-relaxed">
        {loop.cycle.map((path, index) => (
          <Fragment key={`${path}-${index}`}>
            {index > 0 && <span className="text-muted-foreground"> → </span>}
            <button
              type="button"
              title={path}
              onClick={() => handlers.onSelectFile(path)}
              onMouseEnter={() => handlers.onHover({ kind: "file", path })}
              onMouseLeave={() => handlers.onHover(null)}
              className="hover:text-accent hover:underline"
            >
              {path}
            </button>
          </Fragment>
        ))}
      </p>
      {loop.size > members.size && (
        <p className="font-mono text-[10px] text-muted-foreground">
          +{loop.size - members.size} more files in the same loop
        </p>
      )}
    </li>
  );
}

function InsightsPanel({
  files,
  edges,
  handlers,
  open,
  onToggle,
}: {
  files: readonly SourceFile[];
  edges: readonly ParsedEdge[];
  handlers: RowHandlers;
  open: boolean;
  onToggle: () => void;
}) {
  // Nothing is computed until the panel is opened: it is a place to go, not
  // something the pane does while it renders.
  const insights = useMemo(
    () => (open ? findInsights(files, edges, reachedWithoutImport(files)) : null),
    [open, files, edges],
  );

  return (
    <section className="border-t border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-baseline justify-between px-3 py-2 hover:bg-surface-muted"
      >
        <span className="text-[10px] font-semibold text-muted-foreground">
          Insights
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {open ? "hide" : "show"}
        </span>
      </button>

      {insights !== null && (
        <div className="pb-2">
          <InsightBlock
            title="Nothing imports"
            count={insights.nothingImports.paths.length}
            sentence={INSIGHT_SENTENCES.nothingImports}
          >
            {insights.nothingImports.paths.length === 0 ? (
              <EmptyLine>Every file is imported by something.</EmptyLine>
            ) : (
              <PathRows paths={insights.nothingImports.paths} {...handlers} />
            )}
            {insights.nothingImports.reached > 0 && (
              <EmptyLine>
                {insights.nothingImports.reached} files nothing imports are
                reached by the framework or toolchain instead — pages, routes,
                layouts, middleware, config, tests and scripts — so they are
                counted here, not listed as unused.
              </EmptyLine>
            )}
          </InsightBlock>

          <InsightBlock
            title="Import loops"
            count={insights.loops.length}
            sentence={INSIGHT_SENTENCES.loops}
          >
            {insights.loops.length === 0 ? (
              <EmptyLine>No file reaches itself through imports.</EmptyLine>
            ) : (
              <ul>
                {insights.loops.map((loop) => (
                  <LoopRow
                    key={`${loop.size}:${loop.cycle[0]}`}
                    loop={loop}
                    handlers={handlers}
                  />
                ))}
              </ul>
            )}
          </InsightBlock>

          <InsightBlock
            title="Imported widely"
            count={insights.widelyImported.length}
            sentence={INSIGHT_SENTENCES.widelyImported}
          >
            {insights.widelyImported.length === 0 ? (
              <EmptyLine>
                No file is imported that many times.
              </EmptyLine>
            ) : (
              <ul>
                {insights.widelyImported.map((file) => (
                  <PathRow
                    key={file.path}
                    path={file.path}
                    count={file.fanIn}
                    highlighted={highlights(
                      handlers.hover,
                      handlers.folded,
                      file.path,
                    )}
                    onSelectFile={handlers.onSelectFile}
                    onHover={handlers.onHover}
                  />
                ))}
              </ul>
            )}
          </InsightBlock>

          <InsightBlock
            title="Long files"
            count={insights.longFiles.length}
            sentence={INSIGHT_SENTENCES.longFiles}
          >
            {insights.longFiles.length === 0 ? (
              <EmptyLine>No file is that long.</EmptyLine>
            ) : (
              <ul>
                {insights.longFiles.map((file) => (
                  <PathRow
                    key={file.path}
                    path={file.path}
                    count={file.lines}
                    highlighted={highlights(
                      handlers.hover,
                      handlers.folded,
                      file.path,
                    )}
                    onSelectFile={handlers.onSelectFile}
                    onHover={handlers.onHover}
                  />
                ))}
              </ul>
            )}
          </InsightBlock>
        </div>
      )}
    </section>
  );
}

function FileStructure({
  files,
  edges,
  framework,
  roles,
  routes,
  folded,
  path,
  hover,
  onSelectFile,
  onHover,
}: Pick<
  DetailPaneProps,
  | "files"
  | "edges"
  | "framework"
  | "roles"
  | "routes"
  | "folded"
  | "hover"
  | "onSelectFile"
  | "onHover"
> & { path: string }) {
  const detail = useMemo(
    () => describeFile(files, edges, path),
    [files, edges, path],
  );
  const kind = fileKindOf(detail.file.extension);
  const role = roles.find((assignment) => assignment.path === path);
  const fileRoutes = routes.filter((route) => route.path === path);

  /*
    Which walk is showing belongs to this pane, not to the map: it is a reading
    aid, and selecting another file elsewhere should not open one. Keeping the
    request's own path means a stale one can never describe the wrong file.
  */
  const [request, setRequest] = useState<{
    path: string;
    direction: WalkDirection;
  } | null>(null);
  const direction = request?.path === path ? request.direction : null;

  const walk = useMemo(
    () =>
      direction === null
        ? null
        : walkEdges({ edges, from: path, direction }),
    [edges, path, direction],
  );

  const handlers: RowHandlers = { folded, hover, onSelectFile, onHover };

  return (
    <div>
      <header className="px-3 py-2">
        <button
          type="button"
          title={detail.file.path}
          onClick={() => onSelectFile(detail.file.path)}
          className="block w-full break-all text-left font-mono text-[11px] font-semibold hover:text-accent"
        >
          {detail.file.path}
        </button>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
          {kind.label} · {role === undefined ? "No role" : roleLabel(framework, role.role)} ·{" "}
          {detail.file.lines} lines
        </p>
      </header>

      <div className="flex gap-1 px-3 pb-2">
        <WalkButton
          direction="in"
          active={direction}
          onChoose={(chosen) =>
            setRequest(
              direction === chosen ? null : { path, direction: chosen },
            )
          }
        />
        <WalkButton
          direction="out"
          active={direction}
          onChoose={(chosen) =>
            setRequest(
              direction === chosen ? null : { path, direction: chosen },
            )
          }
        />
      </div>

      {walk !== null && <WalkSection walk={walk} handlers={handlers} />}

      <Section title="Depends on" count={detail.imports.length}>
        {detail.imports.length === 0 ? (
          <EmptyLine>This file imports nothing.</EmptyLine>
        ) : (
          <PathRows paths={detail.imports} {...handlers} />
        )}
      </Section>

      <Section title="Imported by" count={detail.importers.length}>
        {detail.importers.length === 0 ? (
          <EmptyLine>Nothing imports this file.</EmptyLine>
        ) : (
          <PathRows paths={detail.importers} {...handlers} />
        )}
      </Section>

      {fileRoutes.length > 0 && (
        <Section title="Routes" count={fileRoutes.length}>
          <ul>
            {fileRoutes.map((route) => (
              <li
                key={`${route.method} ${route.pattern}`}
                className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-2 px-3 py-1"
              >
                <span className="font-mono text-[10px] text-muted-foreground">
                  {route.method}
                </span>
                <span className="break-all font-mono text-[10px] leading-snug">
                  {route.pattern}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function FolderStructure({
  folded,
  id,
}: Pick<DetailPaneProps, "folded"> & { id: string }) {
  const entry = folded.modules.find((module) => module.id === id);
  if (!entry) {
    throw new Error(`Cannot describe unknown folder ${id}.`);
  }

  const kinds = countByFileKind(entry.files);

  return (
    <div>
      <header className="px-3 py-2">
        <h2 className="break-all font-mono text-[11px] font-semibold">
          {entry.id === "." ? "Repository root" : entry.id}
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
          {entry.files.length} files
        </p>
      </header>

      <Section title="Kinds">
        <ul>
          {kinds.map((row) => (
            <li
              key={row.kind}
              className="flex items-center gap-2 px-3 py-1 text-[11px]"
            >
              <KindSwatch kind={row.kind} />
              <span className="min-w-0 flex-1 truncate">{row.label}</span>
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {row.count}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function RouteTable({
  framework,
  routes,
  hover,
  onSelectFile,
  onHover,
}: Pick<
  DetailPaneProps,
  "framework" | "routes" | "hover" | "onSelectFile" | "onHover"
>) {
  if (routes.length === 0) {
    return (
      <div className="px-3 py-3">
        <p className="text-[11px]">No routes were recovered.</p>
        <p className="mt-1 text-[10px] text-muted-foreground">
          {framework === "none"
            ? "No framework adapter matched this repository."
            : "No route in this repository could be read with both its method and full pattern."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <header className="px-3 py-2">
        <h2 className="text-[11px] font-semibold">Routes</h2>
        <p className="font-mono text-[10px] text-muted-foreground">
          {routes.length} recovered
        </p>
      </header>

      <ul className="border-t border-border">
        {routes.map((route) => {
          const highlighted =
            hover?.kind === "file" && hover.path === route.path;

          return (
            <li key={`${route.method} ${route.pattern}`}>
              <button
                type="button"
                title={route.path}
                onClick={() => onSelectFile(route.path)}
                onMouseEnter={() => onHover({ kind: "file", path: route.path })}
                onMouseLeave={() => onHover(null)}
                className={`grid w-full grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 px-3 py-1 text-left ${
                  highlighted ? "bg-accent/10" : "hover:bg-surface-muted"
                }`}
              >
                <span className="font-mono text-[10px] text-muted-foreground">
                  {route.method}
                </span>
                <span className="break-all font-mono text-[10px] leading-snug">
                  {route.pattern}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="px-3 py-2 text-[10px] text-muted-foreground">
        Click a route to open the file that declares it.
      </p>
    </div>
  );
}

function ExplanationEmpty() {
  return (
    <div className="px-3 py-3">
      <p className="text-[11px]">No explanation yet.</p>
      <p className="mt-1 text-[10px] text-muted-foreground">
        Explanations fill this tab once there is a model call behind them.
      </p>
    </div>
  );
}

export function DetailPane(props: DetailPaneProps) {
  const { selection, tab, onTabChange } = props;

  // Opened by a click and left open, so coming back to the map does not fold
  // the panel the reader just opened.
  const [insightsOpen, setInsightsOpen] = useState(false);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="tablist"
        aria-label="Detail"
        className="flex shrink-0 border-b border-border"
      >
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => onTabChange(entry.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-[11px] ${
              tab === entry.id
                ? "border-accent text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
        {tab === "routes" ? (
          <RouteTable {...props} />
        ) : tab === "explanation" ? (
          <ExplanationEmpty />
        ) : selection === null ? (
          <RepositoryStructure
            {...props}
            insightsOpen={insightsOpen}
            onToggleInsights={() => setInsightsOpen((open) => !open)}
          />
        ) : selection.kind === "module" ? (
          <FolderStructure folded={props.folded} id={selection.id} />
        ) : (
          <FileStructure {...props} path={selection.path} />
        )}
      </div>
    </div>
  );
}
