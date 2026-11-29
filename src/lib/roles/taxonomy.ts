/*
  The rail's vocabulary, kept apart from the adapters so a browser component can
  read the category names without pulling the parser, ts-morph or the filesystem
  into its bundle.

  Order is reading order and never changes for a given repository: routable
  surfaces first, then the layers behind them. A framework missing from this
  table has no named categories, so every one of its files is Unidentified.
*/

export type RoleCategory = {
  id: string;
  label: string;
};

/** The rail row for files no adapter named. Never an adapter's own role. */
export const UNIDENTIFIED_CATEGORY_ID = "unidentified";
export const UNIDENTIFIED_LABEL = "Unidentified";

/*
  The classifier's vocabulary. None of these decide a route or an entry point,
  so they can sit in the rail beside the framework's categories without
  competing with the adapter's structural roles. An adapter is still validated
  against its framework's list only; these are never emitted by convention.
*/
export const AI_ROLE_CATEGORIES = [
  { id: "service", label: "Services" },
  { id: "repository", label: "Repositories" },
  { id: "model", label: "Models" },
  { id: "util", label: "Utilities" },
  { id: "config", label: "Config" },
  { id: "component", label: "Components" },
  { id: "hook", label: "Hooks" },
] as const satisfies readonly RoleCategory[];

/** Every answer the classifier may give. The prompt reads this list. */
export type AiRole = (typeof AI_ROLE_CATEGORIES)[number]["id"];

const TAXONOMY: Record<string, readonly RoleCategory[]> = {
  nextjs: [
    { id: "page", label: "Page routes" },
    { id: "api", label: "API endpoints" },
    { id: "action", label: "Server actions" },
    { id: "layout", label: "Layouts" },
    { id: "component", label: "Components" },
    { id: "hook", label: "Hooks" },
  ],
  nestjs: [
    { id: "controller", label: "Controllers" },
    { id: "service", label: "Services" },
    { id: "module", label: "Modules" },
    { id: "entity", label: "Entities" },
  ],
  express: [
    { id: "route", label: "Routes" },
    { id: "controller", label: "Controllers" },
    { id: "service", label: "Services" },
    { id: "model", label: "Models" },
    { id: "middleware", label: "Middleware" },
    { id: "config", label: "Config" },
    { id: "test", label: "Tests" },
  ],
  react: [
    { id: "component", label: "Components" },
    { id: "hook", label: "Hooks" },
  ],
};

const FRAMEWORK_LABELS: Record<string, string> = {
  nextjs: "Next.js",
  nestjs: "NestJS",
  express: "Express",
  react: "React",
  none: "none detected",
};

/** Fixed for a framework, empty for a repository no adapter claimed. */
export function roleCategories(framework: string): readonly RoleCategory[] {
  return TAXONOMY[framework] ?? [];
}

/*
  What the rail may show: the framework's categories in their fixed order, then
  the classifier's categories that the framework does not already name. A role
  the classifier assigns therefore appears once, in the framework's position
  when both know it.
*/
export function allRoleCategories(
  framework: string,
): readonly RoleCategory[] {
  const base = roleCategories(framework);
  const seen = new Set(base.map((entry) => entry.id));

  return [
    ...base,
    ...AI_ROLE_CATEGORIES.filter((entry) => !seen.has(entry.id)),
  ];
}

export function roleLabel(framework: string, role: string): string {
  const category = allRoleCategories(framework).find(
    (entry) => entry.id === role,
  );
  return category?.label ?? role;
}

export function frameworkLabel(framework: string): string {
  return FRAMEWORK_LABELS[framework] ?? framework;
}
