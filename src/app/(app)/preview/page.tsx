import { join } from "node:path";

import { PreviewExplorer } from "@/components/explorer/preview-explorer";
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
  return (
    <PreviewExplorer
      repoName={ANALYSIS.repo.name}
      framework={ANALYSIS.repo.framework}
      files={FILES}
      edges={ANALYSIS.edges}
    />
  );
}
