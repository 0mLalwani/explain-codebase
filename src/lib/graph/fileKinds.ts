import type { ParsedFile } from "../parser/types";

/*
  A file kind is the parser's extension and nothing else. The rail shows
  framework roles from the adapter; these extension groups remain the folder
  panel's vocabulary, because a folder is summarised by what its files are
  written in.

  The four groups are deliberately coarse: they separate what the code is
  written in, which is all the parsed output can prove.
*/
export const FILE_KINDS = ["typescript", "tsx", "javascript", "jsx"] as const;

export type FileKind = (typeof FILE_KINDS)[number];

type FileKindSpec = {
  id: FileKind;
  label: string;
  extensions: readonly string[];
};

const FILE_KIND_SPECS: readonly FileKindSpec[] = [
  {
    id: "typescript",
    label: "TypeScript",
    extensions: [".ts", ".mts", ".cts"],
  },
  { id: "tsx", label: "TSX", extensions: [".tsx"] },
  {
    id: "javascript",
    label: "JavaScript",
    extensions: [".js", ".mjs", ".cjs"],
  },
  { id: "jsx", label: "JSX", extensions: [".jsx"] },
];

const SPEC_BY_EXTENSION = new Map<string, FileKindSpec>(
  FILE_KIND_SPECS.flatMap((spec) =>
    spec.extensions.map((extension) => [extension, spec] as const),
  ),
);

export type FileKindCount = {
  kind: FileKind;
  label: string;
  count: number;
};

/** The kind of one file, for the detail pane's header. */
export function fileKindOf(extension: string): {
  kind: FileKind;
  label: string;
} {
  const spec = SPEC_BY_EXTENSION.get(extension.toLowerCase());
  if (!spec) {
    throw new Error(`No file kind for extension "${extension}".`);
  }
  return { kind: spec.id, label: spec.label };
}

type KindedFile = Pick<ParsedFile, "path" | "extension">;

/*
  Ordered by count so the rail leads with what the repository is mostly made
  of; ties fall back to the label so the same data always draws the same rows.
  An extension the parser can emit but this file doesn't know throws rather than
  silently shrinking the total — a rail that doesn't add up to the parsed file
  count is worse than one that fails.
*/
export function countByFileKind(
  files: readonly KindedFile[],
): FileKindCount[] {
  const counts = new Map<FileKind, number>();

  for (const file of files) {
    const spec = SPEC_BY_EXTENSION.get(file.extension.toLowerCase());
    if (!spec) {
      throw new Error(
        `No file kind for extension "${file.extension}" (${file.path}).`,
      );
    }
    counts.set(spec.id, (counts.get(spec.id) ?? 0) + 1);
  }

  return FILE_KIND_SPECS.filter((spec) => counts.has(spec.id))
    .map((spec) => ({
      kind: spec.id,
      label: spec.label,
      count: counts.get(spec.id) ?? 0,
    }))
    .sort(
      (left, right) =>
        right.count - left.count || left.label.localeCompare(right.label),
    );
}
