import type { FileKind } from "@/lib/graph/fileKinds";

/*
  Literal class names, because Tailwind only sees what is written out. The
  swatch appears in the rail and in the pane's folder structure, so both read
  the same mapping.
*/
export const KIND_SWATCH: Record<FileKind, string> = {
  typescript: "bg-kind-typescript",
  tsx: "bg-kind-tsx",
  javascript: "bg-kind-javascript",
  jsx: "bg-kind-jsx",
};

export function KindSwatch({ kind }: { kind: FileKind }) {
  return (
    <span
      aria-hidden
      className={`size-2 shrink-0 rounded-sm ${KIND_SWATCH[kind]}`}
    />
  );
}
