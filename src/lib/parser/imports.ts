import {
  Node,
  SyntaxKind,
  type CallExpression,
  type SourceFile,
} from "ts-morph";

import type { EdgeKind } from "./types";

export type RawImport = {
  specifier: string;
  kind: EdgeKind;
};

export type ImportScan = {
  imports: RawImport[];
  /** Dynamic imports whose argument isn't a literal string: counted, never guessed. */
  nonLiteralDynamicImports: Array<{ line: number; text: string }>;
  /** require() calls whose argument isn't a literal string: counted, never guessed. */
  nonLiteralRequires: Array<{ line: number; text: string }>;
};

/* A literal module specifier, or nothing. Anything computed is not read. */
function literalSpecifier(node: Node | undefined): string | null {
  if (!node) return null;
  if (
    Node.isStringLiteral(node) ||
    Node.isNoSubstitutionTemplateLiteral(node)
  ) {
    return node.getLiteralText();
  }
  return null;
}

/* `require("x")` and nothing else: a call to an identifier spelled require. */
function isRequireCall(call: CallExpression): boolean {
  const expression = call.getExpression();
  return Node.isIdentifier(expression) && expression.getText() === "require";
}

/*
  `module.exports = require("./x")` hands the whole module on, which is a
  re-export rather than an import of it. Reading the exported names is what
  separates the two shapes; the names themselves are not needed for an edge,
  so nothing about them is collected.
*/
function handsOnWholeModule(call: CallExpression): boolean {
  const parent = call.getParent();
  if (!parent || !Node.isBinaryExpression(parent)) return false;
  if (parent.getOperatorToken().getKind() !== SyntaxKind.EqualsToken) {
    return false;
  }
  // The call must be the whole right-hand side, not one term of an expression.
  if (parent.getRight().getStart() !== call.getStart()) return false;

  const left = parent.getLeft();
  return (
    Node.isPropertyAccessExpression(left) &&
    left.getExpression().getText() === "module" &&
    left.getName() === "exports"
  );
}

/*
  Five syntax forms become edges: a plain import, a re-export with a module
  specifier, a dynamic import with a literal string, a require() call with a
  literal string, and TypeScript's `import x = require("y")`, which is that same
  call spelled as a declaration. The resolver never sees a specifier that had to
  be guessed, so a computed argument is counted and left out.
*/
export function scanImports(sourceFile: SourceFile): ImportScan {
  const imports: RawImport[] = [];
  const nonLiteralDynamicImports: Array<{ line: number; text: string }> = [];
  const nonLiteralRequires: Array<{ line: number; text: string }> = [];

  for (const declaration of sourceFile.getImportDeclarations()) {
    // import { add } from "./math";
    const specifier = declaration.getModuleSpecifierValue();
    if (specifier) imports.push({ specifier, kind: "import" });
  }

  for (const declaration of sourceFile.getExportDeclarations()) {
    // export { add };
    // => no module specifier
    if (!declaration.hasModuleSpecifier()) continue;
    // export { add } from "./math";
    // => has "./math"
    const specifier = declaration.getModuleSpecifierValue();
    if (specifier) imports.push({ specifier, kind: "re-export" });
  }

  // import add = require("./math");
  for (const declaration of sourceFile.getDescendantsOfKind(
    SyntaxKind.ImportEqualsDeclaration,
  )) {
    const reference = declaration.getModuleReference();
    if (!Node.isExternalModuleReference(reference)) continue;

    const specifier = literalSpecifier(reference.getExpression());
    if (specifier === null) {
      nonLiteralRequires.push({
        line: declaration.getStartLineNumber(),
        text: declaration.getText(),
      });
    } else {
      imports.push({ specifier, kind: "require" });
    }
  }

  for (const call of sourceFile.getDescendantsOfKind(
    SyntaxKind.CallExpression,
  )) {
    if (isRequireCall(call)) {
      const specifier = literalSpecifier(call.getArguments()[0]);

      if (specifier === null) {
        nonLiteralRequires.push({
          line: call.getStartLineNumber(),
          text: call.getText(),
        });
      } else {
        imports.push({
          specifier,
          kind: handsOnWholeModule(call) ? "re-export" : "require",
        });
      }
      continue;
    }

    if (call.getExpression().getKind() !== SyntaxKind.ImportKeyword) continue;

    // import("async-smth-literal") expressions
    const specifier = literalSpecifier(call.getArguments()[0]);
    if (specifier !== null) {
      imports.push({ specifier, kind: "dynamic-import" });
    } else {
      // import(smth-var) expressions
      nonLiteralDynamicImports.push({
        line: call.getStartLineNumber(),
        text: call.getText(),
      });
    }
  }

  return { imports, nonLiteralDynamicImports, nonLiteralRequires };
}
