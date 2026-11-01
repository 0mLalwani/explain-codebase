import { Node, type SourceFile } from "ts-morph";

import type {
  AdapterInput,
  AdapterOutput,
  FileSummary,
  FrameworkAdapter,
  HttpMethod,
  ParsedRoute,
} from "../types";
import { HTTP_METHODS } from "../types";
import { baseName, conventionalRole, isRepositoryScope } from "./conventions";

/*
  Next.js knowledge lives here and nowhere else. Roles come from the file names
  the framework itself reserves; routes come from the folder chain and, for a
  route handler, from the HTTP methods the file exports.

  Anything the conventions cannot state exactly is left out: a route needs both
  a method and a full pattern from the syntax, or it does not exist.
*/

const SCRIPT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
]);

const HANDLER_DECORATORS = new Set<string>(HTTP_METHODS);

const PAGE_FILES = new Set(["page"]);
const ROUTE_FILES = new Set(["route"]);
const LAYOUT_FILES = new Set(["layout", "template"]);

type RootKind = "app" | "pages";

type RouteRoot = {
  kind: RootKind;
  prefix: string;
  relative: string;
};

function routeRootOf(path: string): RouteRoot | null {
  for (const kind of ["app", "pages"] as const) {
    for (const prefix of [`${kind}/`, `src/${kind}/`]) {
      if (path.startsWith(prefix)) {
        return { kind, prefix, relative: path.slice(prefix.length) };
      }
    }
  }
  return null;
}

function isSourceFile(file: FileSummary): boolean {
  return SCRIPT_EXTENSIONS.has(file.extension.toLowerCase());
}

function detectsNext(files: readonly FileSummary[]): boolean {
  if (
    files.some(
      (file) =>
        isRepositoryScope(file.path) && baseName(file) === "next.config",
    )
  ) {
    return true;
  }

  return files.some((file) => {
    if (!isSourceFile(file)) return false;
    const root = routeRootOf(file.path);
    if (root === null) return false;

    const base = baseName(file);
    if (root.kind === "app") {
      return (
        PAGE_FILES.has(base) ||
        ROUTE_FILES.has(base) ||
        LAYOUT_FILES.has(base)
      );
    }

    // A "pages" folder on its own is not proof; these files are.
    return (
      base === "index" ||
      base === "_app" ||
      base === "_document" ||
      root.relative.startsWith("api/")
    );
  });
}

function stripExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? name : name.slice(0, dot);
}

/*
  URL from folder segments. Route groups, parallel slots and interception
  markers are not part of the address; a private folder is not routable at all.
  A null means "no route", never "guess".
*/
function appSegments(folder: string): string[] | null {
  const segments: string[] = [];

  for (const segment of folder.split("/")) {
    if (segment === "") continue;
    if (segment.startsWith("_") || segment.startsWith(".")) return null;
    // Interception markers re-address a route the adapter cannot resolve
    // exactly, so the route is absent rather than reported at the wrong path.
    if (segment.startsWith("(.")) return null;
    if (segment.startsWith("(") || segment.startsWith("@")) continue;
    segments.push(segment);
  }

  return segments;
}

function patternOf(segments: readonly string[]): string {
  return segments.length === 0 ? "/" : `/${segments.join("/")}`;
}

function folderOf(relative: string): string {
  const slash = relative.lastIndexOf("/");
  return slash === -1 ? "" : relative.slice(0, slash);
}

function handlerMethods(sourceFile: SourceFile): HttpMethod[] {
  const methods = new Set<HttpMethod>();

  for (const name of sourceFile.getExportedDeclarations().keys()) {
    if (HANDLER_DECORATORS.has(name)) methods.add(name as HttpMethod);
  }

  return [...methods];
}

function isMethodProperty(node: Node): boolean {
  return (
    Node.isPropertyAccessExpression(node) && node.getName() === "method"
  );
}

/*
  Pages-router API handlers declare their methods in code, not in the filename.
  Only a literal comparison against req.method is exact; a handler that checks
  something else reports no route at all.
*/
function declaredMethods(sourceFile: SourceFile): HttpMethod[] {
  const methods = new Set<HttpMethod>();

  const take = (value: string): void => {
    if (HTTP_METHODS.includes(value as HttpMethod)) {
      methods.add(value as HttpMethod);
    }
  };

  sourceFile.forEachDescendant((node) => {
    if (Node.isBinaryExpression(node)) {
      const operator = node.getOperatorToken().getText();
      if (operator !== "===" && operator !== "==") return;

      const left = node.getLeft();
      const right = node.getRight();

      if (isMethodProperty(left) && Node.isStringLiteral(right)) {
        take(right.getLiteralValue());
      } else if (isMethodProperty(right) && Node.isStringLiteral(left)) {
        take(left.getLiteralValue());
      }
      return;
    }

    if (Node.isSwitchStatement(node) && isMethodProperty(node.getExpression())) {
      for (const clause of node.getClauses()) {
        if (!Node.isCaseClause(clause)) continue;
        const expression = clause.getExpression();
        if (Node.isStringLiteral(expression)) take(expression.getLiteralValue());
      }
    }
  });

  return [...methods];
}

function hasUseServerDirective(sourceFile: SourceFile): boolean {
  const first = sourceFile.getStatements()[0];
  if (first === undefined || !Node.isExpressionStatement(first)) return false;

  const expression = first.getExpression();
  return (
    Node.isStringLiteral(expression) &&
    expression.getLiteralValue() === "use server"
  );
}

function appFile(
  file: FileSummary,
  sourceFile: SourceFile,
  root: RouteRoot,
): { role: string | null; routes: ParsedRoute[] } {
  const base = baseName(file);
  const folder = folderOf(root.relative);
  const segments = appSegments(folder);

  if (PAGE_FILES.has(base)) {
    if (segments === null) return { role: null, routes: [] };
    return {
      role: "page",
      routes: [
        { path: file.path, method: "GET", pattern: patternOf(segments) },
      ],
    };
  }

  if (ROUTE_FILES.has(base)) {
    const methods = handlerMethods(sourceFile);
    if (segments === null || methods.length === 0) {
      return { role: null, routes: [] };
    }
    const pattern = patternOf(segments);
    return {
      role: "api",
      routes: methods.map((method) => ({
        path: file.path,
        method,
        pattern,
      })),
    };
  }

  if (LAYOUT_FILES.has(base)) return { role: "layout", routes: [] };

  return { role: null, routes: [] };
}

function pagesFile(
  file: FileSummary,
  sourceFile: SourceFile,
  root: RouteRoot,
): { role: string | null; routes: ParsedRoute[] } {
  const base = baseName(file);
  if (base.startsWith("_")) return { role: null, routes: [] };

  const behaviour = root.relative.split("/").pop();
  if (behaviour === undefined) throw new Error(`No file name in ${file.path}.`);

  const segments = root.relative.split("/");
  segments.pop();
  const stem = stripExtension(behaviour);
  if (stem !== "index") segments.push(stem);
  const pattern = patternOf(segments);

  if (root.relative.startsWith("api/")) {
    const methods = declaredMethods(sourceFile);
    return {
      role: "api",
      routes: methods.map((method) => ({
        path: file.path,
        method,
        pattern,
      })),
    };
  }

  return {
    role: "page",
    routes: [{ path: file.path, method: "GET", pattern }],
  };
}

function analyze(input: AdapterInput): AdapterOutput {
  const roles: AdapterOutput["roles"] = [];
  const routes: ParsedRoute[] = [];

  for (const source of input.sources) {
    const { file, sourceFile } = source;
    if (!isRepositoryScope(file.path)) continue;

    const root = routeRootOf(file.path);

    let result: { role: string | null; routes: ParsedRoute[] } = {
      role: hasUseServerDirective(sourceFile) ? "action" : null,
      routes: [],
    };

    if (root !== null && isSourceFile(file)) {
      const structural =
        root.kind === "app"
          ? appFile(file, sourceFile, root)
          : pagesFile(file, sourceFile, root);
      result = {
        role: structural.role ?? result.role,
        routes: structural.routes,
      };
    }

    const role = result.role ?? conventionalRole(file);
    if (role !== null) roles.push({ path: file.path, role });
    routes.push(...result.routes);
  }

  return { roles, routes };
}

export const nextAdapter: FrameworkAdapter = {
  id: "nextjs",
  detect: detectsNext,
  analyze,
};
