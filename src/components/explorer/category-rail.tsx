"use client";

import { KindSwatch } from "@/components/kind-swatch";
import type { FileKind, FileKindCount } from "@/lib/graph/fileKinds";

/*
  The categories are file kinds and nothing else. Picking one dims everything
  outside it on the map; it never removes a file, because the shape of the whole
  repository is the thing being read.

  Every file belongs to exactly one kind, so the per-panel matches always add up
  to the number counted here.
*/
export type CategoryRailProps = {
  repoName: string;
  fileCount: number;
  kinds: readonly FileKindCount[];
  active: FileKind | null;
  onSelect: (kind: FileKind | null) => void;
};

function CategoryRow({
  label,
  count,
  active,
  kind,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  kind?: FileKind;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex w-full items-center gap-2 border-l-2 px-3 py-1.5 text-left ${
        active
          ? "border-accent bg-accent/10"
          : "border-transparent hover:bg-surface-muted"
      }`}
    >
      {kind === undefined ? (
        <span aria-hidden className="size-2 shrink-0" />
      ) : (
        <KindSwatch kind={kind} />
      )}
      <span className="min-w-0 flex-1 truncate text-[11px]">{label}</span>
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
        {count}
      </span>
    </button>
  );
}

export function CategoryRail({
  repoName,
  fileCount,
  kinds,
  active,
  onSelect,
}: CategoryRailProps) {
  return (
    <aside
      aria-label="File categories"
      className="flex min-h-0 flex-col overflow-y-auto border-r border-border"
    >
      <header className="border-b border-border px-3 py-2">
        <h1 className="truncate font-mono text-[11px] font-semibold">
          {repoName}
        </h1>
        <p className="font-mono text-[10px] text-muted-foreground">
          {fileCount} files parsed
        </p>
      </header>

      <ul className="border-t border-border">
        <li>
          <CategoryRow
            label="All files"
            count={fileCount}
            active={active === null}
            onClick={() => onSelect(null)}
          />
        </li>
        {kinds.map((row) => (
          <li key={row.kind}>
            <CategoryRow
              label={row.label}
              count={row.count}
              kind={row.kind}
              active={active === row.kind}
              // Clicking the category that is already on puts the map back.
              onClick={() => onSelect(active === row.kind ? null : row.kind)}
            />
          </li>
        ))}
      </ul>
    </aside>
  );
}
