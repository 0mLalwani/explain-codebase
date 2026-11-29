"use client";

import { Fragment, type ReactNode } from "react";

/*
  The prompt permits exactly three pieces of formatting: inline code, bold and
  bullets. This renderer implements those three and nothing else. Anything the
  model adds — headings, numbered lists, tables, a stray asterisk — is stripped
  or flattened, because a pane this narrow should never show markdown with the
  renderer missing.

  A path is only a link when it is in the set the model was handed. That set is
  computed from the same edge list that drew the map, so an invented path stays
  plain text and the phase 11 check can catch it.
*/

export type ExplanationBodyProps = {
  body: string;
  knownPaths: ReadonlySet<string>;
  onSelectFile: (path: string) => void;
};

function PathLink({
  path,
  onSelectFile,
}: {
  path: string;
  onSelectFile: (path: string) => void;
}) {
  return (
    <button
      type="button"
      title={path}
      onClick={() => onSelectFile(path)}
      className="break-all font-mono text-accent hover:underline"
    >
      {path}
    </button>
  );
}

/*
  Split a whitespace-delimited token into surrounding punctuation and a core.
  The core is checked against the exact path set; punctuation stays as text.
  This is what lets "see `src/lib/foo.ts`." link the path and keep the full stop.
*/
const TOKEN = /^([([{'"“‘]*)(.*?)([)\]}.,;:!?'"”’]*)$/;

function plainText(
  text: string,
  knownPaths: ReadonlySet<string>,
  onSelectFile: (path: string) => void,
  nextKey: () => string,
): ReactNode[] {
  // Outside inline code, these three characters are only ever markdown
  // artifacts here. Removing them is what guarantees no stray markers.
  const cleaned = text.replace(/[*`#]/g, "");
  const parts = cleaned.split(/(\s+)/);

  return parts.map((part) => {
    if (part === "") return null;
    if (/^\s+$/.test(part)) return part;

    const match = part.match(TOKEN);
    if (match) {
      const [, prefix, core, suffix] = match;
      if (core !== "" && knownPaths.has(core)) {
        return (
          <Fragment key={nextKey()}>
            {prefix}
            <PathLink path={core} onSelectFile={onSelectFile} />
            {suffix}
          </Fragment>
        );
      }
    }

    return part;
  });
}

function inline(
  text: string,
  knownPaths: ReadonlySet<string>,
  onSelectFile: (path: string) => void,
  nextKey: () => string,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let buffer = "";
  let index = 0;

  const flush = () => {
    if (buffer !== "") {
      nodes.push(...plainText(buffer, knownPaths, onSelectFile, nextKey));
      buffer = "";
    }
  };

  while (index < text.length) {
    if (text.startsWith("**", index)) {
      const end = text.indexOf("**", index + 2);
      if (end !== -1) {
        flush();
        nodes.push(
          <strong key={nextKey()}>
            {inline(
              text.slice(index + 2, end),
              knownPaths,
              onSelectFile,
              nextKey,
            )}
          </strong>,
        );
        index = end + 2;
        continue;
      }

      // An opening marker with no partner is markdown, not content.
      index += 2;
      continue;
    }

    if (text[index] === "`") {
      const end = text.indexOf("`", index + 1);
      if (end !== -1) {
        flush();
        const raw = text.slice(index + 1, end).trim();
        const core = raw.replace(/[.,;:]+$/, "");

        if (knownPaths.has(core)) {
          nodes.push(
            <Fragment key={nextKey()}>
              <PathLink path={core} onSelectFile={onSelectFile} />
              {raw.slice(core.length)}
            </Fragment>,
          );
        } else {
          nodes.push(
            <code key={nextKey()} className="font-mono text-[10px]">
              {raw}
            </code>,
          );
        }

        index = end + 1;
        continue;
      }

      index += 1;
      continue;
    }

    buffer += text[index];
    index += 1;
  }

  flush();
  return nodes;
}

type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "bullets"; items: string[] };

function toBlocks(body: string): Block[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];

  let paragraph: string[] = [];
  let bullets: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };

  const flushBullets = () => {
    if (bullets.length > 0) {
      blocks.push({ kind: "bullets", items: bullets });
      bullets = [];
    }
  };

  for (const rawLine of lines) {
    let line = rawLine.trimEnd();

    if (line.trim() === "") {
      flushParagraph();
      flushBullets();
      continue;
    }

    // Horizontal rules carry no content in a pane like this.
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      flushParagraph();
      flushBullets();
      continue;
    }

    const heading = /^\s*#{1,6}\s+/.test(line);
    const quote = /^\s*>\s?/.test(line);
    if (heading || quote) {
      flushParagraph();
      flushBullets();
    }

    line = line.replace(/^\s*#{1,6}\s*/, "").replace(/^\s*>\s?/, "");
    if (line.trim() === "") continue;

    // Numbered lists are not permitted, but a model will sometimes use them.
    // They become bullets rather than leaking "1." into the prose.
    const bullet = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      bullets.push(bullet[1]);
      continue;
    }

    flushBullets();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushBullets();

  return blocks;
}

export function ExplanationBody({
  body,
  knownPaths,
  onSelectFile,
}: ExplanationBodyProps) {
  const blocks = toBlocks(body);

  return (
    <div className="space-y-2 px-3 py-2 text-[11px] leading-snug">
      {blocks.map((block, index) => {
        const blockKey = `block-${index}`;
        let key = 0;
        const nextKey = () => `${blockKey}-${key++}`;

        if (block.kind === "paragraph") {
          return (
            <p key={blockKey}>
              {inline(block.text, knownPaths, onSelectFile, nextKey)}
            </p>
          );
        }

        return (
          <ul key={blockKey} className="space-y-1 pl-4">
            {block.items.map((item, itemIndex) => {
              const itemKey = `${blockKey}-${itemIndex}`;
              let itemPart = 0;
              const nextItemKey = () => `${itemKey}-${itemPart++}`;

              return (
                <li key={itemKey} className="list-disc">
                  {inline(item, knownPaths, onSelectFile, nextItemKey)}
                </li>
              );
            })}
          </ul>
        );
      })}
    </div>
  );
}
