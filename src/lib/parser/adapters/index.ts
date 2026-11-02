import type { FrameworkAdapter } from "../types";
import { expressAdapter } from "./express";
import { nestAdapter } from "./nest";
import { nextAdapter } from "./next";
import { reactAdapter } from "./react";

/*
  Detection order, and the first match wins. The list is the only framework
  knowledge parsing code sees: the adapters themselves are the imports above.

  Express is claimed before Nest because a dependency named in a file is
  stronger evidence than a filename suffix: an Express repository can name its
  files user.controller.js without being NestJS. Express is claimed before React
  because an Express repository may also hold a JSX front end, and the server is
  the repository's identity.
*/
export const ADAPTERS: readonly FrameworkAdapter[] = [
  nextAdapter,
  expressAdapter,
  nestAdapter,
  reactAdapter,
];
