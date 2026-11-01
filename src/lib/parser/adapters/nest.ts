import { Node, type Decorator, type SourceFile } from "ts-morph";

import type {
  AdapterInput,
  AdapterOutput,
  FileSummary,
  FrameworkAdapter,
  HttpMethod,
  ParsedRoute,
} from "../types";
import { baseName, isRepositoryScope } from "./conventions";

/*
  NestJS knowledge lives here. A role is the filename suffix the framework's
  own CLI generates. A route is a controller decorator and a method decorator
  read literally; when either argument is not a string literal, that route is
  absent rather than approximated.
*/

type NestRole = "controller" | "service" | "module" | "entity";

const ROLE_SUFFIXES: readonly { suffix: string; role: NestRole }[] = [
  { suffix: ".controller", role: "controller" },
  { suffix: ".service", role: "service" },
  { suffix: ".module", role: "module" },
  { suffix: ".entity", role: "entity" },
];

const HTTP_DECORATORS: Record<string, HttpMethod> = {
  Get: "GET",
  Post: "POST",
  Put: "PUT",
  Patch: "PATCH",
  Delete: "DELETE",
  Head: "HEAD",
  Options: "OPTIONS",
};

function roleOf(file: FileSummary): NestRole | null {
  const base = baseName(file);
  for (const entry of ROLE_SUFFIXES) {
    if (base.endsWith(entry.suffix)) return entry.role;
  }
  return null;
}

/*
  Services and entities are common names elsewhere too, so they only count as
  roles once Nest has been claimed. Controllers and modules are the markers that
  make the claim: a repository with either is a NestJS repository.
*/
function hasNestMarker(file: FileSummary): boolean {
  const role = roleOf(file);
  return role === "controller" || role === "module";
}

function detectsNest(files: readonly FileSummary[]): boolean {
  return files.some(
    (file) => isRepositoryScope(file.path) && hasNestMarker(file),
  );
}

/*
  No argument means the empty path. One string literal (or a template with no
  substitutions) is the path. Anything else — a variable, an object literal —
  cannot be read exactly, so the caller drops the route.
*/
function decoratorPath(decorator: Decorator): string | null {
  const args = decorator.getArguments();

  if (args.length === 0) return "";
  if (args.length !== 1) return null;

  const [argument] = args;
  if (
    Node.isStringLiteral(argument) ||
    Node.isNoSubstitutionTemplateLiteral(argument)
  ) {
    return argument.getLiteralValue();
  }

  return null;
}

function joinRoute(prefix: string, path: string): string {
  const segments = [...prefix.split("/"), ...path.split("/")].filter(
    (segment) => segment !== "",
  );

  return segments.length === 0 ? "/" : `/${segments.join("/")}`;
}

function routesIn(file: FileSummary, sourceFile: SourceFile): ParsedRoute[] {
  if (roleOf(file) !== "controller") return [];

  const routes: ParsedRoute[] = [];

  for (const controller of sourceFile.getClasses()) {
    const controllerDecorator = controller.getDecorator("Controller");
    if (!controllerDecorator) continue;

    const prefix = decoratorPath(controllerDecorator);
    if (prefix === null) continue;

    for (const method of controller.getMethods()) {
      for (const decorator of method.getDecorators()) {
        const httpMethod = HTTP_DECORATORS[decorator.getName()];
        if (httpMethod === undefined) continue;

        const path = decoratorPath(decorator);
        if (path === null) continue;

        routes.push({
          path: file.path,
          method: httpMethod,
          pattern: joinRoute(prefix, path),
        });
      }
    }
  }

  return routes;
}

function analyze(input: AdapterInput): AdapterOutput {
  const roles: AdapterOutput["roles"] = [];
  const routes: ParsedRoute[] = [];

  for (const { file, sourceFile } of input.sources) {
    if (!isRepositoryScope(file.path)) continue;

    const role = roleOf(file);
    if (role !== null) roles.push({ path: file.path, role });
    routes.push(...routesIn(file, sourceFile));
  }

  return { roles, routes };
}

export const nestAdapter: FrameworkAdapter = {
  id: "nestjs",
  detect: detectsNest,
  analyze,
};
