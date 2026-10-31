import { Node, SyntaxKind, type SourceFile } from "ts-morph";

import type { EdgeKind } from "./types";

export type RawImport = {
  specifier: string;
  kind: EdgeKind;
};

export type ImportScan = {
  imports: RawImport[];
  /** Dynamic imports whose argument isn't a literal string: counted, never guessed. */
  nonLiteralDynamicImports: Array<{ line: number; text: string }>;
};

/*
  Three syntax forms become edges: a plain import, a re-export with a module
  specifier, and a dynamic import with a literal string. `import x = require()`
  and `require()` are out of scope for this phase and are not counted here.
*/
export function scanImports(sourceFile: SourceFile): ImportScan {
  const imports: RawImport[] = [];
  const nonLiteralDynamicImports: Array<{ line: number; text: string }> = [];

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

  for (const call of sourceFile.getDescendantsOfKind(
    SyntaxKind.CallExpression,
  )) {
    if (call.getExpression().getKind() !== SyntaxKind.ImportKeyword) continue;

    const argument = call.getArguments()[0];

  // import("async-smth-literal") expressions
    if (
      argument &&
      (Node.isStringLiteral(argument) ||
        Node.isNoSubstitutionTemplateLiteral(argument))
    ) {
      imports.push({
        specifier: argument.getLiteralText(),
        kind: "dynamic-import",
      });
    } else { // import(smth-var) expressions
      nonLiteralDynamicImports.push({
        line: call.getStartLineNumber(),
        text: call.getText(),
      });
    }
  }

  //{
    // imports: [
    //   { specifier: "react",     kind: "import" },
    //   { specifier: "./math",    kind: "import" },
    //   { specifier: "./button",  kind: "re-export" },
    //   { specifier: "./heavy",   kind: "dynamic-import" },
    // ]
    // nonLiteralDynamicImports: [
    //   { line: 5, text: "import(`./pages/${n}`)" }
    // ]
  // }
  return { imports, nonLiteralDynamicImports };
}
