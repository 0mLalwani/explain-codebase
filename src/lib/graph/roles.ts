import type { ParsedRole } from "../parser/types";
import {
  allRoleCategories,
  type RoleCategory,
} from "../roles/taxonomy";

/*
  Rail arithmetic. A role only counts if the framework names it or the
  classifier is allowed to answer it, so a stored role from a future vocabulary
  cannot silently create a row. Everything left over is one Unidentified count,
  which is the only category this module invents.
*/

export type RoleCategoryCount = RoleCategory & {
  count: number;
};

export type RoleCounts = {
  /** Non-empty categories, in the framework's fixed reading order. */
  categories: RoleCategoryCount[];
  unidentified: number;
  /** Paths the rail can filter the map by. */
  roleByPath: Map<string, string>;
};

export function countByRole(
  files: readonly { path: string }[],
  roles: readonly ParsedRole[],
  framework: string,
): RoleCounts {
  const allowed = new Set(allRoleCategories(framework).map((entry) => entry.id));
  const roleByPath = new Map<string, string>();

  for (const assignment of roles) {
    if (allowed.has(assignment.role)) {
      roleByPath.set(assignment.path, assignment.role);
    }
  }

  const counts = new Map<string, number>();
  for (const file of files) {
    const role = roleByPath.get(file.path);
    if (role === undefined) continue;
    counts.set(role, (counts.get(role) ?? 0) + 1);
  }

  const categories = allRoleCategories(framework)
    .map((entry) => ({ ...entry, count: counts.get(entry.id) ?? 0 }))
    .filter((entry) => entry.count > 0);

  const identified = [...counts.values()].reduce(
    (total, count) => total + count,
    0,
  );

  return {
    categories,
    unidentified: files.length - identified,
    roleByPath,
  };
}
