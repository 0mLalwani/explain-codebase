"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { DependencyCanvas } from "@/components/canvas/canvas";
import { foldModules, type SourceFile } from "@/lib/graph/fold";
import { countByRole } from "@/lib/graph/roles";
import type { Coverage, ParsedEdge, ParsedRole, ParsedRoute } from "@/lib/parser/types";
import { UNIDENTIFIED_CATEGORY_ID } from "@/lib/roles/taxonomy";

import { CategoryRail } from "./category-rail";
import { CoverageBanner } from "./coverage-banner";
import { DetailPane } from "./detail-pane";
import type { PaneTab, RevealRequest, Selection } from "./types";

export type ExplorerProps = {
  analysisId: string;
  repoName: string;
  framework: string;
  files: readonly SourceFile[];
  edges: readonly ParsedEdge[];
  roles: readonly ParsedRole[];
  routes: readonly ParsedRoute[];
  coverage: Coverage;
};

/*
  The rail, the map and the pane are three views of one selection, so the state
  lives here rather than in any child. Every answer below is arithmetic over
  data already in the browser; nothing here fetches.
*/
export function Explorer({
  analysisId,
  repoName,
  framework,
  files,
  edges,
  roles,
  routes,
  coverage,
}: ExplorerProps) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hover, setHover] = useState<Selection | null>(null);
  const [openModules, setOpenModules] = useState<readonly string[]>([]);
  // The open tab is deliberately independent of the selection: comparing
  // explanations across files should not reopen it each time.
  const [tab, setTab] = useState<PaneTab>("structure");
  const [reveal, setReveal] = useState<RevealRequest | null>(null);
  const revealNonce = useRef(0);
  const [activeRole, setActiveRole] = useState<string | null>(null);

  const folded = useMemo(() => foldModules(files, edges), [files, edges]);
  const roleCounts = useMemo(
    () => countByRole(files, roles, framework),
    [files, roles, framework],
  );

  // Every file in the chosen category. Null means no category is on, which is
  // a different thing from a category matching nothing.
  const matching = useMemo(() => {
    if (activeRole === null) return null;

    const paths = new Set<string>();
    for (const file of files) {
      const role = roleCounts.roleByPath.get(file.path);
      const belongs =
        activeRole === UNIDENTIFIED_CATEGORY_ID
          ? role === undefined
          : role === activeRole;
      if (belongs) paths.add(file.path);
    }
    return paths;
  }, [activeRole, files, roleCounts]);

  const openModule = useCallback((id: string) => {
    // Opening from the map is not a reveal: a request left over from an
    // earlier pane click must not scroll a freshly opened panel.
    setReveal(null);
    setOpenModules((previous) =>
      previous.includes(id) ? previous : [...previous, id],
    );
  }, []);

  const closeModule = useCallback((id: string) => {
    setOpenModules((previous) => previous.filter((item) => item !== id));
    setSelection((previous) =>
      previous?.kind === "module" && previous.id === id ? null : previous,
    );
  }, []);

  /*
    A path clicked in the pane may name a row inside a folded folder. Selecting
    it is not enough if the row is not on screen, so open its module and ask
    that panel to scroll the row into view.
  */
  const selectFile = useCallback(
    (path: string) => {
      const moduleId = folded.owner.get(path);
      if (!moduleId) {
        throw new Error(`Cannot select unknown file ${path}.`);
      }

      setSelection({ kind: "file", path });
      revealNonce.current += 1;
      setReveal({ path, nonce: revealNonce.current });
      setOpenModules((previous) =>
        previous.includes(moduleId) ? previous : [...previous, moduleId],
      );
    },
    [folded],
  );

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[11rem_minmax(0,1fr)_18rem] grid-rows-[minmax(0,1fr)] overflow-hidden">
      <CategoryRail
        repoName={repoName}
        fileCount={files.length}
        categories={roleCounts.categories}
        unidentified={roleCounts.unidentified}
        active={activeRole}
        onSelect={setActiveRole}
      />

      <section
        aria-label="Dependency map"
        className="flex min-h-0 min-w-0 flex-col"
      >
        <CoverageBanner coverage={coverage} />
        <div className="min-h-0 flex-1">
          <DependencyCanvas
            repoName={repoName}
            edges={edges}
            folded={folded}
            selection={selection}
            hover={hover}
            openModules={openModules}
            reveal={reveal}
            matching={matching}
            onSelect={setSelection}
            onHover={setHover}
            onOpenModule={openModule}
            onCloseModule={closeModule}
          />
        </div>
      </section>

      <aside
        aria-label="Detail"
        className="flex min-h-0 flex-col border-l border-border"
      >
        <DetailPane
          analysisId={analysisId}
          repoName={repoName}
          framework={framework}
          files={files}
          edges={edges}
          roles={roles}
          routes={routes}
          folded={folded}
          selection={selection}
          hover={hover}
          tab={tab}
          onTabChange={setTab}
          onSelectFile={selectFile}
          onHover={setHover}
        />
      </aside>
    </div>
  );
}
