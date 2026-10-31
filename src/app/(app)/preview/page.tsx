import { join } from "node:path";

import { PreviewCanvas } from "@/components/canvas/preview-canvas";
import type { FileKind } from "@/lib/graph/fileKinds";
import { countByFileKind } from "@/lib/graph/fileKinds";
import type { SourceFile } from "@/lib/graph/fold";
import { readParseResult } from "@/lib/parser/read";

/*
  Phase 4's scaffolding: a real parse checked in as data so the interface can be
  drawn without an account, a database or a network. The file is validated on
  the way in, so the types here come from the parser's contract rather than a
  cast. Regenerate it with:

    npm run parse -- <excalidraw checkout> --out src/data/excalidraw.json --verify

  This route and the data file go away once analyses are stored properly.
*/
const DATA_FILE = join(process.cwd(), "src", "data", "explain-codebase.json");
const ANALYSIS = readParseResult(DATA_FILE);

// Only what the canvas draws; the parser's output is not reshaped, just read.
const FILES: SourceFile[] = ANALYSIS.files.map(
  ({ path, folder, name, extension, fanIn, fanOut }) => ({
    path,
    folder,
    name,
    extension,
    fanIn,
    fanOut,
  }),
);

// Literal class names, because Tailwind only sees what is written out.
const SWATCH: Record<FileKind, string> = {
  typescript: "bg-kind-typescript",
  tsx: "bg-kind-tsx",
  javascript: "bg-kind-javascript",
  jsx: "bg-kind-jsx",
};

export default function PreviewPage() {
  const kinds = countByFileKind(FILES);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[11rem_minmax(0,1fr)_18rem]">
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
            <li key={row.kind} className="flex items-center gap-2 px-3 py-1.5">
              <span
                aria-hidden
                className={`size-2 shrink-0 rounded-sm ${SWATCH[row.kind]}`}
              />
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

      <section aria-label="Dependency map" className="min-h-0 min-w-0">
        <PreviewCanvas
          repoName={ANALYSIS.repo.name}
          files={FILES}
          edges={ANALYSIS.edges}
        />
      </section>

      <aside aria-label="Detail" className="min-h-0 border-l border-border" />
    </div>
  );
}
