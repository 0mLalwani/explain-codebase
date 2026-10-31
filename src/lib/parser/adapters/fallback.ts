import type { FrameworkAdapter } from "../types";

/*
  The only framework knowledge in this phase: none. It matches anything, so
  every repository parses and the output always names the framework it was
  read as. Real adapters are added in a later phase and run before this one.
*/
export const fallbackAdapter: FrameworkAdapter = {
  id: "none",
  detect: () => true,
};
