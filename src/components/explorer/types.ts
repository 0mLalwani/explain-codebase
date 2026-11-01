/*
  Selection and hover are the same value: one thing on the map is either a
  module or a file. The pane and the canvas share it so a row hovered in one
  can light up in the other.
*/
export type Selection =
  | { kind: "module"; id: string }
  | { kind: "file"; path: string };

export type PaneTab = "structure" | "routes" | "explanation";

/**
 * One-shot request to bring a file's row into view. The nonce lets the same
 * path be revealed twice in a row, which a plain path cannot express.
 */
export type RevealRequest = {
  path: string;
  nonce: number;
};
