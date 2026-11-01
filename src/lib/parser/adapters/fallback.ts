import type { AdapterOutput, FrameworkAdapter } from "../types";

/*
  The adapter for a repository no framework claimed. It names no roles and
  recovers no routes, so every file is Unidentified and the route table is
  empty — absent rather than approximate.
*/
export const fallbackAdapter: FrameworkAdapter = {
  id: "none",
  detect: () => true,
  analyze: (): AdapterOutput => ({ roles: [], routes: [] }),
};
