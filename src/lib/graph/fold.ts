import type { ParsedEdge, ParsedFile } from "../parser/types";

/*
  Folding is the rule the whole map rests on: every directory starts as a node,
  then a directory holding fewer than `threshold` files merges into its parent.
  The repository's own shape picks the depth; nothing here knows about folders
  in advance.

  Each threshold is computed from scratch. Raising it is a new pass over the
  original tree, never an edit of the previous result.
*/

/** What the parser knows about a file before it is placed in a module. */
export type SourceFile = Pick<
  ParsedFile,
  "path" | "folder" | "name" | "extension" | "lines" | "fanIn" | "fanOut"
>;

export type ModuleFile = SourceFile & {
  /** Distinct files outside the module that import this file. */
  externalFanIn: number;
  /** Distinct files outside the module that this file imports. */
  externalFanOut: number;
};

export type Module = {
  /** Folder path, "." for files at the repository root. */
  id: string;
  files: ModuleFile[];
  /**
   * Dependency pairs crossing the module's boundary, i.e. the sum of its
   * files' counts. A file outside importing three files in here counts three
   * times, which is exactly the number of lines the panel can draw.
   */
  fanIn: number;
  fanOut: number;
};

export type FoldResult = {
  threshold: number;
  modules: Module[];
  /** File path to module id, for turning file edges into module edges. */
  owner: Map<string, string>;
};

const TARGET_MODULE_COUNT = 24;

function parentOf(folder: string): string {
  if (folder === ".") return ".";
  const slash = folder.lastIndexOf("/");
  return slash === -1 ? "." : folder.slice(0, slash);
}

function depthOf(folder: string): number {
  return folder === "." ? 0 : folder.split("/").length;
}

function buildDirectories(
  files: readonly SourceFile[],
): Map<string, Set<string>> {
  const directories = new Map<string, Set<string>>();

  const ensure = (folder: string): Set<string> => {
    let held = directories.get(folder);
    if (!held) {
      held = new Set<string>();
      directories.set(folder, held);
    }
    return held;
  };

  for (const file of files) {
    ensure(file.folder).add(file.path);

    let folder = file.folder;
    while (folder !== ".") {
      folder = parentOf(folder);
      ensure(folder);
    }
  }

  return directories;
}

/*
  One pass. Directories are grouped by depth and the deepest group is handled
  first, so a folder that survives is considered only after everything below it
  has either survived or merged into it. Every folder in a group is judged
  against the same pre-merge state, and the merges are applied together.
*/
function foldAt(
  files: readonly SourceFile[],
  threshold: number,
): Map<string, Set<string>> {
  const directories = buildDirectories(files);

  const levels = new Map<number, string[]>();
  for (const folder of directories.keys()) {
    if (folder === ".") continue;
    const depth = depthOf(folder);
    const level = levels.get(depth) ?? [];
    level.push(folder);
    levels.set(depth, level);
  }

  const depths = [...levels.keys()].sort((left, right) => right - left);

  for (const depth of depths) {
    const folders = (levels.get(depth) ?? []).sort();
    const merging = folders.filter(
      (folder) => (directories.get(folder)?.size ?? 0) < threshold,
    );

    for (const folder of merging) {
      const parent = parentOf(folder);
      const target = directories.get(parent);
      if (!target) {
        throw new Error(`Parent folder ${parent} is missing for ${folder}.`);
      }
      for (const file of directories.get(folder) ?? []) target.add(file);
      directories.delete(folder);
    }
  }

  return directories;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function addTo(
  sets: Map<string, Set<string>>,
  key: string,
  value: string,
): void {
  let held = sets.get(key);
  if (!held) {
    held = new Set<string>();
    sets.set(key, held);
  }
  held.add(value);
}

export function foldModules(
  files: readonly SourceFile[],
  edges: readonly ParsedEdge[],
): FoldResult {
  if (files.length === 0) {
    throw new Error("Cannot fold a repository with no parsed files.");
  }

  let threshold = 2;
  let directories = foldAt(files, threshold);

  while (directories.size > TARGET_MODULE_COUNT && threshold <= files.length) {
    threshold += 1;
    directories = foldAt(files, threshold);
  }

  const fileByPath = new Map(files.map((file) => [file.path, file]));

  const owner = new Map<string, string>();
  const placed: { id: string; sourceFiles: SourceFile[] }[] = [];

  for (const folder of [...directories.keys()].sort(compareText)) {
    const held = directories.get(folder) ?? new Set<string>();
    const sourceFiles: SourceFile[] = [];

    for (const path of [...held].sort(compareText)) {
      const file = fileByPath.get(path);
      if (!file) {
        throw new Error(`Module ${folder} holds unknown file ${path}.`);
      }
      if (owner.has(path)) {
        throw new Error(`File ${path} appears in two modules.`);
      }
      owner.set(path, folder);
      sourceFiles.push(file);
    }

    placed.push({ id: folder, sourceFiles });
  }

  if (owner.size !== files.length) {
    throw new Error(
      `Folding placed ${owner.size} of ${files.length} files into modules.`,
    );
  }

  /*
    Counts are per file across the module boundary, not per file overall. A row
    showing every importer would claim dependencies the panel never draws, and
    the panel's total would not be the sum of its rows. Counted this way it is.
  */
  const externalIn = new Map<string, Set<string>>();
  const externalOut = new Map<string, Set<string>>();

  for (const edge of edges) {
    const from = owner.get(edge.from);
    const to = owner.get(edge.to);

    // The parser's contract already forbids this; failing here keeps a bad
    // edge from turning into a line that ends nowhere.
    if (!from || !to) {
      throw new Error(
        `Edge ${edge.from} -> ${edge.to} does not start and end in a module.`,
      );
    }
    if (from === to) continue;

    addTo(externalIn, edge.to, edge.from);
    addTo(externalOut, edge.from, edge.to);
  }

  const modules: Module[] = placed.map(({ id, sourceFiles }) => {
    let fanIn = 0;
    let fanOut = 0;

    const files: ModuleFile[] = sourceFiles.map((file) => {
      const externalFanIn = externalIn.get(file.path)?.size ?? 0;
      const externalFanOut = externalOut.get(file.path)?.size ?? 0;
      fanIn += externalFanIn;
      fanOut += externalFanOut;

      return { ...file, externalFanIn, externalFanOut };
    });

    return { id, files, fanIn, fanOut };
  });

  return { threshold, modules, owner };
}
