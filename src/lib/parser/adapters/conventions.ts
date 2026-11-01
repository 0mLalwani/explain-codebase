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
  The files a repository-wide framework claim covers: the root, or a root src/.
  A nested package is a different project even when it happens to use Next.js,
  so its config and its JSX never decide what this repository is.
*/
export function isRepositoryScope(path: string): boolean {
  return !path.includes("/") || path.startsWith("src/");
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
