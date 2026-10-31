/*
  Labels are the shortest thing that is still unique among what's on screen.
  A folder is tried by its last path segment first; only folders that share that
  segment move up a level. Because two suffixes of different lengths can never
  be equal, resolving collisions at each length is enough to make the result
  unique.
*/
export function shortestUniqueLabels(
  folders: readonly string[],
  rootLabel: string,
): Map<string, string> {
  const labels = new Map<string, string>();

  const sorted = folders.filter((folder) => folder !== ".").sort();

  for (const folder of sorted) {
    const segments = folder.split("/");

    for (let length = 1; length <= segments.length; length += 1) {
      const candidate = segments.slice(-length).join("/");
      const matches = sorted.filter(
        (other) => other.split("/").slice(-length).join("/") === candidate,
      ).length;

      if (matches === 1) {
        labels.set(folder, candidate);
        break;
      }
    }

    if (!labels.has(folder)) {
      labels.set(folder, folder);
    }
  }

  const used = new Set(labels.values());
  labels.set(".", used.has(rootLabel) ? "." : rootLabel);

  return labels;
}
