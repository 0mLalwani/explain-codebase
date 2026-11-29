import { createHash } from "node:crypto";

export function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

/*
  A folder has no bytes of its own, so its cache key is the hashes of the files
  it holds. Adding, removing or editing a file changes the key; re-ordering the
  list does not.
*/
export function folderHash(
  files: readonly { path: string; hash: string }[],
): string {
  const sorted = [...files].sort((left, right) =>
    left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
  );

  return sha256(sorted.map((file) => `${file.path}\u0000${file.hash}`).join("\n"));
}
