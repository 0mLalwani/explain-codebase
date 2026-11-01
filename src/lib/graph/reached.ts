import type { SourceFile } from "./fold";

/*
  Files that something other than an import reaches: the framework, the test
  runner, the build or the browser. The import graph never shows these, so
  listing them under "nothing imports" would report the limits of the parser's
  view as a fact about the code.

  This is framework knowledge, and it is the one place allowed to read a path
  and decide what a file is. It sits here, not in the parser and not inside any
  graph calculation, because phase 8 replaces it with real adapters: the
  insights take the set as an argument and never look at a path themselves.

  Convention only, no contents. A file wrongly left out goes missing from one
  list; a file wrongly included would be described as unused, which is worse.
*/

const ENTRY_NAMES = new Set([
  "page",
  "layout",
  "template",
  "loading",
  "error",
  "global-error",
  "not-found",
  "route",
  "middleware",
  "default",
  "instrumentation",
]);

/** next.config.js, vite.config.mts, babel.config.js, .lintstagedrc.js … */
function isConfigName(name: string): boolean {
  const base = name.replace(/\.[cm]?[jt]sx?$/i, "").toLowerCase();
  return base.endsWith("config") || base.endsWith("rc") || base === "tsconfig";
}

function isTestName(name: string): boolean {
  return /\.(test|spec)\.[cm]?[jt]sx?$/i.test(name) || /^setupTests\./i.test(name);
}

/** Folders whose files a runner or the browser opens rather than an import. */
const TOOLCHAIN_FOLDERS = new Set([
  "__tests__",
  "tests",
  "test",
  "e2e",
  "scripts",
  "bin",
  "public",
  "static",
]);

/** Route entries are files directly inside one of these. */
const ROUTE_FOLDERS = new Set(["app", "pages"]);

function isReached(file: SourceFile): boolean {
  const segments = file.folder === "." ? [] : file.folder.split("/");
  const base = file.name.replace(/\.[cm]?[jt]sx?$/i, "");

  if (ENTRY_NAMES.has(base.toLowerCase())) return true;
  if (isConfigName(file.name)) return true;
  if (isTestName(file.name)) return true;

  // A top-level index/main/bootstrap is an entry point for the package or the
  // page that loads it. Deeper ones are ordinary modules.
  if (segments.length === 0 && ["index", "main", "bootstrap"].includes(base)) {
    return true;
  }

  if (segments.some((segment) => TOOLCHAIN_FOLDERS.has(segment.toLowerCase()))) {
    return true;
  }

  // Anything under a pages/ or app/ directory is a route the framework loads
  // by path. True for Next.js and for anything built like it.
  return segments.some((segment) => ROUTE_FOLDERS.has(segment.toLowerCase()));
}

export function reachedWithoutImport(
  files: readonly SourceFile[],
): ReadonlySet<string> {
  const reached = new Set<string>();

  for (const file of files) {
    if (isReached(file)) reached.add(file.path);
  }

  return reached;
}
