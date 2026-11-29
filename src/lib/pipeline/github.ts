import { formatBytes } from "@/lib/format";
import { sha256 } from "@/lib/explain/hash";

import { messageOf } from "./errors";

/*
  Fetching is deliberately unauthenticated. No repository scope is requested
  and no token is read or stored, so only public repositories exist here. The
  commit is resolved before the archive is requested, so the SHA recorded on
  the analysis is the exact tree that was parsed.
*/

const GITHUB_API = "https://api.github.com";
const GITHUB_ARCHIVE = "https://codeload.github.com";
const GITHUB_RAW = "https://raw.githubusercontent.com";
const REQUEST_TIMEOUT_MS = 30_000;
const ARCHIVE_TIMEOUT_MS = 120_000;

/*
  Every Explain click asks whether the analysis is still current. The head SHA
  is one API call; holding it for a minute keeps a reader clicking through a
  pane from spending the unauthenticated hourly budget on the same answer.
*/
const HEAD_TTL_MS = 60_000;
const headCache = new Map<string, { sha: string; at: number }>();

/*
  The archive is buffered in memory before it is extracted, so its size has to
  be bounded before it gets there. GitHub declares the length up front; the
  streamed total is what is actually enforced.
*/
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;

const GITHUB_HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "explain-codebase",
  "X-GitHub-Api-Version": "2022-11-28",
} as const;

export type RepositoryRef = {
  owner: string;
  name: string;
  /** Lowercased so two casings of one repository share a project row. */
  url: string;
};

export type RepositoryArchive = {
  commitSha: string;
  bytes: Uint8Array;
};

const GITHUB_NAME = /^[A-Za-z0-9._-]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, where: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`GitHub's response was missing ${where}.`);
  }
  return value;
}

export function parseRepositoryUrl(input: string): RepositoryRef {
  const raw = input.trim();
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)
    ? raw
    : `https://${raw}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(`"${input}" is not a URL.`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http and https repository URLs are supported.");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new Error("Repository URLs must not contain credentials.");
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    throw new Error("Only github.com repository URLs are supported.");
  }

  const parts = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/");
  if (parts.length !== 2) {
    throw new Error("Paste the repository URL, not a page inside it.");
  }

  const owner = parts[0];
  let name = parts[1];
  if (name.toLowerCase().endsWith(".git")) name = name.slice(0, -4);

  if (
    !GITHUB_NAME.test(owner) ||
    !GITHUB_NAME.test(name) ||
    owner === "." ||
    owner === ".." ||
    name === "." ||
    name === ".."
  ) {
    throw new Error(`"${input}" does not name a GitHub repository.`);
  }

  return {
    owner,
    name,
    url: `https://github.com/${owner.toLowerCase()}/${name.toLowerCase()}`,
  };
}

async function githubJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: GITHUB_HEADERS,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(`Could not reach GitHub: ${messageOf(error)}`);
  }

  if (!response.ok) throw await githubFailure(response, "repository");

  try {
    return await response.json();
  } catch {
    throw new Error("GitHub returned a response that was not JSON.");
  }
}

async function githubFailure(
  response: Response,
  subject: "repository" | "archive",
): Promise<Error> {
  if (response.status === 404) {
    return new Error(
      subject === "repository"
        ? "Repository not found, or it is not public."
        : "GitHub did not return an archive for that commit.",
    );
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get("x-ratelimit-remaining");

    if (remaining === "0") {
      const resetHeader = response.headers.get("x-ratelimit-reset");
      const reset = resetHeader === null ? Number.NaN : Number(resetHeader);
      const when = Number.isFinite(reset)
        ? new Date(reset * 1000).toISOString()
        : null;

      return new Error(
        `GitHub's rate limit is used up${when ? `; it resets at ${when}` : ""}. Try again later.`,
      );
    }

    return new Error(`GitHub refused the request (${response.status}).`);
  }

  let detail = "";
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.message === "string") {
      detail = `: ${body.message}`;
    }
  } catch {
    // The body was not JSON; the status is still the useful part.
  }

  return new Error(`GitHub returned ${response.status}${detail}.`);
}

async function readArchiveBody(response: Response): Promise<Uint8Array> {
  const declared = response.headers.get("content-length");
  if (declared !== null && Number(declared) > MAX_ARCHIVE_BYTES) {
    throw new Error(
      `The repository archive is ${formatBytes(Number(declared))}, over the ${formatBytes(MAX_ARCHIVE_BYTES)} limit.`,
    );
  }

  if (response.body === null) {
    throw new Error("GitHub returned an archive with no body.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    total += value.byteLength;
    if (total > MAX_ARCHIVE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error(
        `The repository archive is larger than the ${formatBytes(MAX_ARCHIVE_BYTES)} limit.`,
      );
    }

    chunks.push(value);
  }

  if (total === 0) throw new Error("GitHub returned an empty archive.");

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
}

/** The current default-branch commit, for deciding whether an analysis is behind. */
export async function fetchHeadCommitSha(ref: RepositoryRef): Promise<string> {
  const cached = headCache.get(ref.url);
  if (cached !== undefined && Date.now() - cached.at < HEAD_TTL_MS) {
    return cached.sha;
  }

  const commits = await githubJson(
    `${GITHUB_API}/repos/${ref.owner}/${ref.name}/commits?per_page=1`,
  );

  if (!Array.isArray(commits) || commits.length === 0) {
    throw new Error("This repository has no commits on its default branch.");
  }

  const commit = commits[0];
  if (!isRecord(commit)) {
    throw new Error("GitHub returned an unexpected commit response.");
  }

  const sha = text(commit.sha, "the commit id");
  if (!/^[0-9a-f]{40}$/i.test(sha)) {
    throw new Error("GitHub returned a commit id that is not a SHA.");
  }

  headCache.set(ref.url, { sha, at: Date.now() });
  return sha;
}

export type FetchedFile = {
  text: string;
  /** sha256 of the raw bytes, the same value the parser stored. */
  hash: string;
};

/*
  File contents come from the exact commit that was parsed, not the branch. A
  force-push can make the commit unreachable; that is reported rather than
  silently explaining a different tree.
*/
export async function fetchFileAtCommit(
  ref: RepositoryRef,
  commitSha: string,
  path: string,
): Promise<FetchedFile> {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const shortSha = commitSha.slice(0, 7);

  let response: Response;
  try {
    response = await fetch(
      `${GITHUB_RAW}/${ref.owner}/${ref.name}/${commitSha}/${encoded}`,
      {
        headers: { "User-Agent": "explain-codebase" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw new Error(`Could not read ${path} from GitHub: ${messageOf(error)}`);
  }

  if (response.status === 404) {
    throw new Error(
      `${path} is not in the repository at commit ${shortSha}.`,
    );
  }
  if (!response.ok) {
    throw new Error(`GitHub returned ${response.status} for ${path}.`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());

  return {
    text: new TextDecoder("utf-8").decode(bytes),
    hash: sha256(bytes),
  };
}

export async function fetchRepositoryArchive(
  ref: RepositoryRef,
): Promise<RepositoryArchive> {
  const metadata = await githubJson(
    `${GITHUB_API}/repos/${ref.owner}/${ref.name}`,
  );

  if (!isRecord(metadata)) {
    throw new Error("GitHub returned an unexpected repository response.");
  }
  if (metadata.private === true) {
    throw new Error("Only public repositories are supported.");
  }

  const defaultBranch = text(metadata.default_branch, "the default branch");

  const commits = await githubJson(
    `${GITHUB_API}/repos/${ref.owner}/${ref.name}/commits?sha=${encodeURIComponent(defaultBranch)}&per_page=1`,
  );

  if (!Array.isArray(commits) || commits.length === 0) {
    throw new Error("This repository has no commits on its default branch.");
  }

  const commit = commits[0];
  if (!isRecord(commit)) {
    throw new Error("GitHub returned an unexpected commit response.");
  }

  const commitSha = text(commit.sha, "the commit id");
  if (!/^[0-9a-f]{40}$/i.test(commitSha)) {
    throw new Error("GitHub returned a commit id that is not a SHA.");
  }

  let response: Response;
  try {
    response = await fetch(
      `${GITHUB_ARCHIVE}/${ref.owner}/${ref.name}/tar.gz/${commitSha}`,
      {
        headers: { "User-Agent": "explain-codebase" },
        signal: AbortSignal.timeout(ARCHIVE_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw new Error(
      `Could not download the repository archive: ${messageOf(error)}`,
    );
  }

  if (!response.ok) throw await githubFailure(response, "archive");

  const bytes = await readArchiveBody(response);

  return { commitSha, bytes };
}
