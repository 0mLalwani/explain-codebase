import type { AdapterInput, AdapterOutput, FileSummary, FrameworkAdapter } from "../types";
import { conventionalRoles, isRepositoryScope } from "./conventions";

/*
  React is the same component and hook conventions the Next.js adapter already
  uses, with no routing. JSX at the repository root or under a root src/ is a
  React repository here; JSX inside a nested package is not proof about the
  repository as a whole.
*/
function detectsReact(files: readonly FileSummary[]): boolean {
  return files.some((file) => {
    if (!isRepositoryScope(file.path)) return false;
    const extension = file.extension.toLowerCase();
    return extension === ".tsx" || extension === ".jsx";
  });
}

function analyze(input: AdapterInput): AdapterOutput {
  const scoped = input.files.filter((file) => isRepositoryScope(file.path));
  return { roles: conventionalRoles(scoped), routes: [] };
}

export const reactAdapter: FrameworkAdapter = {
  id: "react",
  detect: detectsReact,
  analyze,
};
