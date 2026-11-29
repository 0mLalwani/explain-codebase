"use client";

import type { RoleCategoryCount } from "@/lib/graph/roles";
import { UNIDENTIFIED_CATEGORY_ID, UNIDENTIFIED_LABEL } from "@/lib/roles/taxonomy";

/*
  The categories are the framework's role names, in that framework's fixed
  reading order: routable surfaces first, then the layers behind them. Picking
  one dims everything outside it on the map; it never removes a file, because
  the shape of the whole repository is the thing being read.

  Files neither the adapter nor the classifier could name are one Unidentified
  row, so the rows always add up to the file count without inventing a role.
*/
export type CategoryRailProps = {
  repoName: string;
  fileCount: number;
  categories: readonly RoleCategoryCount[];
  unidentified: number;
  active: string | null;
  onSelect: (category: string | null) => void;
};

function CategoryRow({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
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
  categories,
  unidentified,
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
        {categories.map((row) => (
          <li key={row.id}>
            <CategoryRow
              label={row.label}
              count={row.count}
              active={active === row.id}
              // Clicking the category that is already on puts the map back.
              onClick={() => onSelect(active === row.id ? null : row.id)}
            />
          </li>
        ))}
        {unidentified > 0 && (
          <li>
            <CategoryRow
              label={UNIDENTIFIED_LABEL}
              count={unidentified}
              active={active === UNIDENTIFIED_CATEGORY_ID}
              onClick={() =>
                onSelect(
                  active === UNIDENTIFIED_CATEGORY_ID
                    ? null
                    : UNIDENTIFIED_CATEGORY_ID,
                )
              }
            />
          </li>
        )}
      </ul>
    </aside>
  );
}
