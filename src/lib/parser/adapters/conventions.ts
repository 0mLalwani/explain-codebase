import type { FileSummary, ParsedRole } from "../types";

/*
  Roles that are true of a file because of what it is, not because of where it
  sits: a hook's name begins with "use", a component is written in JSX. These
  are the generic roles the framework adapters fall back to, so the rail still
  has concrete names for the files no structural convention claimed.
*/

const HOOK_NAME = /^use[A-Z0-9]/;
const COMPONENT_EXTENSIONS = new Set([".tsx", ".jsx"]);

/** The file name without its extension. */
export function baseName(file: Pick<FileSummary, "name">): string {
  const dot = file.name.lastIndexOf(".");
  return dot <= 0 ? file.name : file.name.slice(0, dot);
}

/*
  The files a repository-wide framework claim covers: the root, a root src/,
  and the framework folders that themselves live at the root. A nested package
  is a different project even when it happens to use the same framework, so its
  config and its JSX never decide what this repository is.
*/
const ROOT_FRAMEWORK_DIRECTORIES = new Set(["app", "pages", "components"]);

export function isRepositoryScope(path: string): boolean {
  if (!path.includes("/")) return true;
  if (path.startsWith("src/")) return true;

  const first = path.slice(0, path.indexOf("/"));
  return ROOT_FRAMEWORK_DIRECTORIES.has(first);
}

export function conventionalRole(file: FileSummary): string | null {
  if (HOOK_NAME.test(baseName(file))) return "hook";
  if (COMPONENT_EXTENSIONS.has(file.extension.toLowerCase())) return "component";
  return null;
}

export function conventionalRoles(
  files: readonly FileSummary[],
): ParsedRole[] {
  const roles: ParsedRole[] = [];

  for (const file of files) {
    const role = conventionalRole(file);
    if (role !== null) roles.push({ path: file.path, role });
  }

  return roles;
}
