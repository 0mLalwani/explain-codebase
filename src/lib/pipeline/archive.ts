import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { x } from "tar";

import { formatBytes } from "@/lib/format";

export type ExtractedRepository = {
  root: string;
  cleanup: () => Promise<void>;
};

/*
  A capped download is not a capped extraction: gzip routinely expands by more
  than ten times, so the unpacked tree needs its own bound. The sizes are read
  from the headers as each entry arrives, before it is written, so an archive
  past the limit stops writing the moment it crosses it.
*/
const MAX_EXTRACTED_BYTES = 500 * 1024 * 1024;

/*
  GitHub archives always wrap the repository in one top-level directory, named
  after the repository and commit. Stripping it means the parser sees the
  repository root, so its tsconfig and aliases resolve as they do on disk.
*/
export async function extractRepositoryArchive(
  bytes: Uint8Array,
): Promise<ExtractedRepository> {
  const workDir = await mkdtemp(join(tmpdir(), "explain-codebase-"));
  const archivePath = join(workDir, "repository.tar.gz");
  const root = join(workDir, "repository");

  await mkdir(root);

  let extractedBytes = 0;
  let tooLarge = false;

  try {
    await writeFile(archivePath, bytes);
    await x({
      file: archivePath,
      cwd: root,
      gzip: true,
      strip: 1,
      strict: true,
      filter: (_path, entry) => {
        if (tooLarge) return false;

        // Directories and links declare no bytes of their own, so this is the
        // size of the tree as it would land on disk.
        extractedBytes += entry.size;
        if (extractedBytes > MAX_EXTRACTED_BYTES) {
          tooLarge = true;
          return false;
        }

        return true;
      },
    });

    if (tooLarge) {
      throw new Error(
        `The archive unpacks to more than ${formatBytes(MAX_EXTRACTED_BYTES)}.`,
      );
    }

    const entries = await readdir(root);
    if (entries.length === 0) {
      throw new Error("The archive contained no files.");
    }
  } catch (error) {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }

  return {
    root,
    // A leftover temp directory must not turn a finished parse into a failed
    // run, so cleanup is best effort.
    cleanup: async () => {
      await rm(workDir, { recursive: true, force: true }).catch(
        () => undefined,
      );
    },
  };
}
