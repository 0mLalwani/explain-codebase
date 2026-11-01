import type { FrameworkAdapter } from "../types";
import { nestAdapter } from "./nest";
import { nextAdapter } from "./next";
import { reactAdapter } from "./react";

/*
  Detection order, and the first match wins. The list is the only framework
  knowledge parsing code sees: the adapters themselves are the imports above.
*/
export const ADAPTERS: readonly FrameworkAdapter[] = [
  nextAdapter,
  nestAdapter,
  reactAdapter,
];
