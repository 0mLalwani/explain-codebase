import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { x } from "tar";

export type ExtractedRepository = {
  root: string;
  cleanup: () => Promise<void>;
};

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

  try {
    await writeFile(archivePath, bytes);
    await x({
      file: archivePath,
      cwd: root,
      gzip: true,
      strip: 1,
      strict: true,
    });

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
