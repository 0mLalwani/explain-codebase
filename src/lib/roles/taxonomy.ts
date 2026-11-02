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

export function roleLabel(framework: string, role: string): string {
  const category = roleCategories(framework).find((entry) => entry.id === role);
  return category?.label ?? role;
}

export function frameworkLabel(framework: string): string {
  return FRAMEWORK_LABELS[framework] ?? framework;
}
