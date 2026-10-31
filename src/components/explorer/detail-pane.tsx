"use client";

import { useMemo, type ReactNode } from "react";

import { KindSwatch } from "@/components/kind-swatch";
import { describeFile, summariseRepository } from "@/lib/graph/details";
import { countByFileKind, fileKindOf } from "@/lib/graph/fileKinds";
import type { FoldResult, SourceFile } from "@/lib/graph/fold";
import type { ParsedEdge } from "@/lib/parser/types";

import type { PaneTab, Selection } from "./types";

export type DetailPaneProps = {
  repoName: string;
  framework: string;
  files: readonly SourceFile[];
  edges: readonly ParsedEdge[];
  folded: FoldResult;
  selection: Selection | null;
  hover: Selection | null;
  tab: PaneTab;
  onTabChange: (tab: PaneTab) => void;
  onSelectFile: (path: string) => void;
  onHover: (target: Selection | null) => void;
};

const TABS: readonly { id: PaneTab; label: string }[] = [
  { id: "structure", label: "Structure" },
  { id: "explanation", label: "Explanation" },
];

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

function RepositoryStructure({
  repoName,
  framework,
  files,
  edges,
  folded,
  hover,
  onSelectFile,
  onHover,
}: Pick<
  DetailPaneProps,
  | "repoName"
  | "framework"
  | "files"
  | "edges"
  | "folded"
  | "hover"
  | "onSelectFile"
  | "onHover"
>) {
  const summary = useMemo(
    () => summariseRepository(files, edges),
    [files, edges],
  );

  // No framework adapter exists yet, so no file has a role. Stating the count
  // is honest; pretending zero were unidentified would not be.
  const unidentified = files.length;

  return (
    <div>
      <header className="px-3 py-2">
        <h2 className="break-all font-mono text-[11px] font-semibold">
          {repoName}
        </h2>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
          Framework: {framework === "none" ? "none detected" : framework}
        </p>
      </header>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-border px-3 py-2 font-mono text-[10px]">
        <dt className="text-muted-foreground">Files</dt>
        <dd className="text-right tabular-nums">{summary.fileCount}</dd>

        <dt className="text-muted-foreground">Imports</dt>
        <dd className="text-right tabular-nums">{summary.importCount}</dd>

        <dt
          className="text-muted-foreground"
          title="No framework adapter is in this phase, so no route is recovered."
        >
          Routes
        </dt>
        <dd className="text-right text-muted-foreground">none detected</dd>

        <dt
          className="text-muted-foreground"
          title="No framework adapter is in this phase, so no file has a role."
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

      <Section title="Nothing imports" count={summary.unimported.length}>
        {summary.unimported.length === 0 ? (
          <EmptyLine>Every file is imported by something.</EmptyLine>
        ) : (
          <ul>
            {summary.unimported.map((file) => (
              <PathRow
                key={file.path}
                path={file.path}
                highlighted={highlights(hover, folded, file.path)}
                onSelectFile={onSelectFile}
                onHover={onHover}
              />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function FileStructure({
  files,
  edges,
  folded,
  path,
  hover,
  onSelectFile,
  onHover,
}: Pick<
  DetailPaneProps,
  | "files"
  | "edges"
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
          {kind.label} · {detail.file.lines} lines
        </p>
      </header>

      <Section title="Depends on" count={detail.imports.length}>
        {detail.imports.length === 0 ? (
          <EmptyLine>This file imports nothing.</EmptyLine>
        ) : (
          <ul>
            {detail.imports.map((imported) => (
              <PathRow
                key={imported}
                path={imported}
                highlighted={highlights(hover, folded, imported)}
                onSelectFile={onSelectFile}
                onHover={onHover}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Imported by" count={detail.importers.length}>
        {detail.importers.length === 0 ? (
          <EmptyLine>Nothing imports this file.</EmptyLine>
        ) : (
          <ul>
            {detail.importers.map((importer) => (
              <PathRow
                key={importer}
                path={importer}
                highlighted={highlights(hover, folded, importer)}
                onSelectFile={onSelectFile}
                onHover={onHover}
              />
            ))}
          </ul>
        )}
      </Section>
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
        {tab === "explanation" ? (
          <ExplanationEmpty />
        ) : selection === null ? (
          <RepositoryStructure {...props} />
        ) : selection.kind === "module" ? (
          <FolderStructure folded={props.folded} id={selection.id} />
        ) : (
          <FileStructure {...props} path={selection.path} />
        )}
      </div>
    </div>
  );
}
