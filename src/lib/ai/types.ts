export type StaleInfo = {
  /** False when GitHub could not be reached; the explanation may still be current. */
  checked: boolean;
  repoMoved: boolean;
  fileChanged: boolean;
  headSha: string | null;
  analysedSha: string;
  checkError: string | null;
};

export type ExplanationView =
  | {
      status: "ready";
      body: string;
      cached: boolean;
      /** Null when a cached explanation was loaded without a staleness check. */
      stale: StaleInfo | null;
    }
  | { status: "stale"; stale: StaleInfo }
  | { status: "error"; message: string };

export type LoadedExplanation = {
  body: string;
};
