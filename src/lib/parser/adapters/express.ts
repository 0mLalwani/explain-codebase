import type { SourceFile } from "ts-morph";

import { scanImports } from "../imports";
import type {
  AdapterInput,
  AdapterOutput,
  FileSummary,
  FrameworkAdapter,
} from "../types";
import { isRepositoryScope, baseName } from "./conventions";

/*
  Express knowledge lives here. Routes are deliberately not recovered: an
  Express app assembles them at runtime from routers, variables and middleware
  chains, so the method and the full pattern are rarely both in the syntax. The
  route table stays empty rather than approximate.

  Roles are the layers real Express repositories name their files after. Both
  spellings are in use: a folder called routes/ and a file called user.routes.js,
  so both are read. Singular and plural are accepted because both are in use.
*/

type ExpressRole =
  | "route"
  | "controller"
  | "service"
  | "model"
  | "middleware"
  | "config"
  | "test";

const FOLDER_ROLES: ReadonlyMap<string, ExpressRole> = new Map([
  ["route", "route"],
  ["routes", "route"],
  ["router", "route"],
  ["routers", "route"],
  ["controller", "controller"],
  ["controllers", "controller"],
  ["service", "service"],
  ["services", "service"],
  ["model", "model"],
  ["models", "model"],
  ["middleware", "middleware"],
  ["middlewares", "middleware"],
  ["config", "config"],
  ["configs", "config"],
  ["test", "test"],
  ["tests", "test"],
  ["__tests__", "test"],
]);

const SUFFIX_ROLES: readonly { suffix: string; role: ExpressRole }[] = [
  { suffix: ".route", role: "route" },
  { suffix: ".routes", role: "route" },
  { suffix: ".controller", role: "controller" },
  { suffix: ".service", role: "service" },
  { suffix: ".model", role: "model" },
  { suffix: ".middleware", role: "middleware" },
  { suffix: ".config", role: "config" },
  { suffix: ".test", role: "test" },
  { suffix: ".spec", role: "test" },
];

/*
  The dependency itself is the evidence: a file that imports or requires
  "express" is the repository saying what it is. A type-only import is a shape
  the code compiles against, not something it runs on, so it is not evidence.
  Files are only scanned when their text mentions the word at all, so a
  repository that has nothing to do with Express costs one string search.
*/
function namesExpress(sourceFile: SourceFile): boolean {
  if (!sourceFile.getFullText().includes("express")) return false;

  const runtimeImport = sourceFile.getImportDeclarations().some(
    (declaration) =>
      !declaration.isTypeOnly() &&
      declaration.getModuleSpecifierValue() === "express",
  );
  if (runtimeImport) return true;

  // A require() call, or `import x = require()`, is a call: always runtime.
  return scanImports(sourceFile).imports.some(
    (entry) => entry.specifier === "express" && entry.kind === "require",
  );
}

function detectsExpress(input: AdapterInput): boolean {
  return input.sources.some(
    ({ file, sourceFile }) =>
      isRepositoryScope(file.path) && namesExpress(sourceFile),
  );
}

/*
  The layer folder is the one at the repository root, or the one directly under
  src/. Reading it there rather than anywhere keeps a nested package's own
  routes/ from becoming this repository's routes, which is the same rule the
  other adapters use to decide what the repository itself is.

  A file's folder is the stronger claim about what it is, so it is checked
  first; the name suffix is the fallback for repositories that name layers in
  files rather than directories.
*/
function layerFolder(file: FileSummary): string | undefined {
  const segments = file.folder.split("/").filter((segment) => segment !== "");
  return segments[0] === "src" ? segments[1] : segments[0];
}

/* A test is a test wherever it sits, so its suffix outranks its folder. */
function isTestFile(base: string): boolean {
  return SUFFIX_ROLES.some(
    (entry) => entry.role === "test" && base.endsWith(entry.suffix),
  );
}

function roleOf(file: FileSummary): ExpressRole | null {
  const base = baseName(file);
  if (isTestFile(base)) return "test";

  const layer = layerFolder(file);
  const folderRole = layer === undefined ? undefined : FOLDER_ROLES.get(layer);
  if (folderRole !== undefined) return folderRole;

  for (const entry of SUFFIX_ROLES) {
    if (base.endsWith(entry.suffix)) return entry.role;
  }

  return null;
}

function analyze(input: AdapterInput): AdapterOutput {
  const roles: AdapterOutput["roles"] = [];

  for (const file of input.files) {
    const role = roleOf(file);
    if (role !== null) roles.push({ path: file.path, role });
  }

  return { roles, routes: [] };
}

export const expressAdapter: FrameworkAdapter = {
  id: "express",
  detect: detectsExpress,
  analyze,
};
