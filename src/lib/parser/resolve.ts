import { existsSync } from "node:fs";
import { dirname, join, isAbsolute, resolve as resolvePath } from "node:path";

import { ts } from "ts-morph";

import { isInside, isInsideNodeModules, toRepositoryPath } from "./paths";

export type Resolution =
  | { kind: "internal"; absolutePath: string }
  | { kind: "external"; reason: string }
  | { kind: "excluded"; reason: string; detail: string | null }
  | { kind: "unresolved"; reason: string; detail: string | null };

export type ModuleResolver = {
  compilerOptions: ts.CompilerOptions;
  resolve: (fromAbsolutePath: string, specifier: string) => Resolution;
};

/*
  Used when the repository has no tsconfig of its own. Chosen to resolve the
  same files a bundler would: extension substitution, index files, and JSON.
*/
const FALLBACK_COMPILER_OPTIONS: ts.CompilerOptions = {
  allowJs: true,
  checkJs: false,
  jsx: ts.JsxEmit.Preserve,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ESNext,
  esModuleInterop: true,
  resolveJsonModule: true,
  skipLibCheck: true,
};

/* The extensions a bundler's resolver substitutes for an extensionless path. */
const RESOLVED_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".d.ts",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
];

/*
  Only the repository's own tsconfig is read, not one found by walking upward.
  Aliases like "@/lib/env" only resolve if the repository's paths are honoured,
  so ignoring this would turn real edges into unresolved imports.
*/
function readCompilerOptions(root: string): ts.CompilerOptions {
  const configPath = resolvePath(root, "tsconfig.json");

  if (!existsSync(configPath)) return FALLBACK_COMPILER_OPTIONS;

  const parsed = ts.getParsedCommandLineOfConfigFile(configPath, {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
  });

  if (!parsed) return FALLBACK_COMPILER_OPTIONS;

  return {
    ...FALLBACK_COMPILER_OPTIONS,
    ...parsed.options,
    // The parser reads JavaScript whatever the repository's own settings say.
    allowJs: true,
    checkJs: false,
  };
}

function matchedPathPattern(
  specifier: string,
  options: ts.CompilerOptions,
): string | null {
  // tsconfig.json option paths
  const paths = options.paths;
  if (!paths) return null;

  return (
    Object.keys(paths).find((pattern) => {
      const star = pattern.indexOf("*");
      if (star === -1) return pattern === specifier;

      const prefix = pattern.slice(0, star);
      const suffix = pattern.slice(star + 1);

      return (
        specifier.length >= prefix.length + suffix.length &&
        specifier.startsWith(prefix) &&
        specifier.endsWith(suffix)
      );
    }) ?? null
  );
}

function hasKnownExtension(path: string): boolean {
  return RESOLVED_EXTENSIONS.some((extension) => path.endsWith(extension));
}

/*
  What the resolver would have tried, computed by us from the specifier rather
  than taken from compiler internals. Named "looked for" so it reads as a list
  of candidate paths, not a claim about why each one failed.
*/
function describeLookups(root: string, basePath: string): string | null {
  const candidates: string[] = [];

  const add = (candidate: string): void => {
    const repositoryPath = toRepositoryPath(root, candidate);
    if (repositoryPath.startsWith("..")) return;
    if (candidates.includes(repositoryPath)) return;
    candidates.push(repositoryPath);
  };

  if (hasKnownExtension(basePath)) add(basePath);
  for (const extension of RESOLVED_EXTENSIONS) add(`${basePath}${extension}`);
  for (const extension of RESOLVED_EXTENSIONS) {
    add(join(basePath, `index${extension}`));
  }

  return candidates.length === 0
    ? null
    : `looked for ${candidates.slice(0, 6).join(", ")}`;
}

export function createModuleResolver(root: string): ModuleResolver {
  const compilerOptions = readCompilerOptions(root);

  return {
    compilerOptions,
    resolve(fromAbsolutePath, specifier) {
      const result = ts.resolveModuleName(
        specifier,
        fromAbsolutePath,
        compilerOptions,
        ts.sys,
      );
      const resolved = result.resolvedModule;

      if (resolved) {
        const absolutePath = resolvePath(resolved.resolvedFileName);

        if (
          isInside(root, absolutePath) &&
          !isInsideNodeModules(root, absolutePath)
        ) {
          return { kind: "internal", absolutePath };
        }

        return {
          kind: "external",
          reason: resolved.isExternalLibraryImport
            ? "dependency"
            : "outside-repository",
        };
      }

      if (specifier.startsWith(".") || isAbsolute(specifier)) {
        const literal = resolvePath(dirname(fromAbsolutePath), specifier);

        // A stylesheet or asset named literally is a deliberate exclusion, not
        // a resolution failure. It exists, it just isn't a module.
        if (existsSync(literal)) {
          return {
            kind: "excluded",
            reason: "non-source-file",
            detail: toRepositoryPath(root, literal),
          };
        }

        return {
          kind: "unresolved",
          reason: "relative-import-not-found",
          detail: describeLookups(root, literal),
        };
      }

      const aliasPattern = matchedPathPattern(specifier, compilerOptions);
      if (aliasPattern !== null) {
        return {
          kind: "unresolved",
          reason: "path-alias-not-found",
          detail: `pattern "${aliasPattern}" matched but no file was found`,
        };
      }

      // Bare specifier that resolved nowhere: it points outside the
      // repository, which is a fact about it, not a failure to resolve.
      return { kind: "external", reason: "bare-specifier" };
    },
  };
}
