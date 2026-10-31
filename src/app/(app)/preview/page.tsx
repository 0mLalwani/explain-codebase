import { join } from "node:path";

import { PreviewExplorer } from "@/components/explorer/preview-explorer";
import { KindSwatch } from "@/components/kind-swatch";
import { countByFileKind } from "@/lib/graph/fileKinds";
import type { SourceFile } from "@/lib/graph/fold";
import { readParseResult } from "@/lib/parser/read";

/*
  Phase 4's scaffolding: a real parse checked in as data so the interface can be
  drawn without an account, a database or a network. The file is validated on
  the way in, so the types here come from the parser's contract rather than a
  cast. Regenerate it with:

    npm run parse -- <excalidraw checkout> --out src/data/explain-codebase.json --verify

  This route and the data file go away once analyses are stored properly.
*/
const DATA_FILE = join(process.cwd(), "src", "data", "excalidraw.json");
const ANALYSIS = readParseResult(DATA_FILE);

// Only what the canvas and pane draw; the parser's output is not reshaped,
// just read.
const FILES: SourceFile[] = ANALYSIS.files.map(
  ({ path, folder, name, extension, lines, fanIn, fanOut }) => ({
    path,
    folder,
    name,
    extension,
    lines,
    fanIn,
    fanOut,
  }),
);

export default function PreviewPage() {
  const kinds = countByFileKind(FILES);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[11rem_minmax(0,1fr)_18rem] grid-rows-[minmax(0,1fr)] overflow-hidden">
      <aside
        aria-label="File categories"
        className="flex min-h-0 flex-col overflow-y-auto border-r border-border"
      >
        <header className="border-b border-border px-3 py-2">
          <h1 className="truncate font-mono text-[11px] font-semibold">
            {ANALYSIS.repo.name}
          </h1>
          <p className="font-mono text-[10px] text-muted-foreground">
            {FILES.length} files parsed
          </p>
        </header>
        <ul>
          {kinds.map((row) => (
            <li
              key={row.kind}
              className="flex items-center gap-2 px-3 py-1.5"
            >
              <KindSwatch kind={row.kind} />
              <span className="min-w-0 flex-1 truncate text-[11px]">
                {row.label}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {row.count}
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <PreviewExplorer
        repoName={ANALYSIS.repo.name}
        framework={ANALYSIS.repo.framework}
        files={FILES}
        edges={ANALYSIS.edges}
      />
    </div>
  );
}
