# explain-codebase

A web app that turns a public GitHub repository into a dependency map you can read. It parses the code with ts-morph, draws the imports that actually exist, and uses a model only to explain what the parser already found.

## What it does

Sign in, pick an organization, and paste a public GitHub repository URL. The app fetches the default branch at a recorded commit, extracts it, parses every TypeScript and JavaScript file, and stores the result.

You get:

- A map of folders as boxes, with imports as lines between them.
- Click a folder to open it into its files, with edges reconnected to the file rows.
- A category rail built from what the code is: pages, API endpoints, controllers, services, hooks, components, and so on.
- A detail pane with imports, importers, blast radius, dependency chain, routes, file kinds, and repository-wide insights.
- An explanation of a file or a folder, written from its real neighbours, cached in Postgres, and marked stale when the repository moves on.
- A coverage banner that says how much was parsed, what was skipped, and why.
- Live progress while a repository is being fetched, parsed, and stored.

## The rule

Every box and every line comes from parsing the code.

An edge exists because the parser resolved a real import, re-export, dynamic import, or `require()` to a real file. If it cannot resolve one, it reports the failure and draws nothing. The AI may explain a file and label an unidentified one. It may not decide that two files are connected, and it may not walk the graph. That arithmetic is done in the browser from the edge list.

The same rule applies to routes: a route is stored only when its method and full path both come from the syntax. Otherwise it is absent.

## How it works

```
GitHub archive -> extract -> walk -> scan imports -> resolve -> adapters
                                                              |
                            Postgres <- store <- parse result <-+
                                |
                             browser: fold -> layout -> map
```

**Ingest.** `src/lib/pipeline` resolves the repository, fetches the commit archive from GitHub, extracts it into a temp directory with size limits, and records the commit SHA. Nothing is cloned and no GitHub token is stored.

**Parse.** `src/lib/parser` is standalone. It takes a directory path and returns files, edges, roles, routes, and a coverage report. It imports no Next.js, React, UI, or database code, and runs from a plain script.

- `walk.ts` selects source files structurally. Whole directories, no size cap, no ranking by line count.
- `imports.ts` finds static imports, re-exports, dynamic imports with literal strings, and `require()` calls.
- `resolve.ts` uses the repository's own `tsconfig.json` and TypeScript's resolver, so path aliases, index files and extension substitution behave as they do in the project.
- `parse.ts` deduplicates edges, computes fan-in and fan-out, and records every import that did not become an edge.

**Adapt.** `src/lib/parser/adapters` holds all framework knowledge. Detection runs in a fixed order — Next.js, Express, NestJS, React, fallback — and the first match wins. Adapters assign roles and, where the syntax is exact, routes. The parser core contains no framework branches.

**Draw.** `src/lib/graph` is pure functions over a file list and an edge list:

- `fold.ts` merges directories bottom-up until the map is roughly two dozen modules.
- `layout.ts` runs dagre, with widths from labels and heights from fan-in.
- `walk.ts` is the single transitive walk used by both blast radius and dependency chain.
- `insights.ts` finds import loops iteratively, plus files nothing imports, widely imported files, and long files.

**Explain.** `src/lib/ai` has one OpenRouter client and one pinned model. An explanation is cached in Postgres, keyed on the analysed content hash, prompt version, and model. On a miss, the prompt is built from the file's one-hop neighbours at the exact commit that was parsed. A cache hit skips the neighbour fetches and the model call. A staleness check compares that commit with the repository head and offers a re-run when the file changed.

**Authorize.** Every row belongs to an organization. Supabase row-level security reads the organization claim from the Clerk session token. Queries carry no organization `where` clause on purpose: if a query returns another organization's row, the policy is wrong.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript strict |
| Parsing | ts-morph |
| Graph | React Flow, dagre |
| Auth and organizations | Clerk |
| Database, RLS, realtime | Supabase Postgres |
| AI | OpenAI SDK against OpenRouter |
| Styling | Tailwind v4 |

## Run it locally

### Requirements

- Node.js 20 or newer
- A Supabase project
- A Clerk application with Organizations enabled
- An OpenRouter API key

### Environment

Create `.env.local` in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

SUPABASE_SERVICE_ROLE_KEY=
OPENROUTER_API_KEY=
```

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL, server and browser |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Request-scoped Supabase clients |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk in the browser |
| `CLERK_SECRET_KEY` | Clerk on the server |
| `SUPABASE_SERVICE_ROLE_KEY` | The background pipeline, after the response has returned. Server only. |
| `OPENROUTER_API_KEY` | File and folder explanations, and labelling unidentified files |

The service role key bypasses row-level security, so it is never sent to the browser. The background run names the organization on every query it makes.

### Supabase and Clerk

1. Apply the migrations in `supabase/migrations` in filename order. With the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`. Alternatively, run the SQL files in the dashboard.
2. In Clerk, enable Organizations and create at least one organization.
3. Activate Clerk's Supabase integration. This adds the `role: authenticated` claim that Supabase expects.
4. In Supabase, open Authentication, then Sign In / Providers, add Clerk as a third-party provider, and paste your Clerk instance domain.
5. Add a row to `public.organizations` for the Clerk organization. The `id` must be the Clerk organization id (`org_...`). Row-level security can only match rows whose organization already exists:

```sql
insert into public.organizations (id, name)
values ('org_your_clerk_org_id', 'Your team')
on conflict do nothing;
```

The seed migration inserts two placeholder organizations with fixed ids. Delete them or replace them with your own:

```sql
delete from public.organizations
where id in (
  'org_3LJO3Z5ul6yEpyewctTasDPyHqW',
  'org_3LMjDx4q5egO9IzSFiu8AiyYKp0'
);
```

Select an organization in the app's switcher before running an analysis. A personal workspace has no organization claim, so the pipeline refuses to start.

### Install and run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The root redirects to `/dashboard`.

Production build:

```bash
npm run build
npm start
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run parse -- <dir> [--out <file>] [--verify]` | Run the parser against any directory. No network, no database. `--verify` requires `--out`. |
| `npm run ingest -- <github-url> --org <clerk-org-id>` | Fetch, parse and store a repository from the terminal. Uses the service role. |

Parse this repository:

```bash
npm run parse -- . --out parse-result.json --verify
```

The `--verify` flag reads the file back through the same validator that every stored analysis passes through, and compares the result.

## Parser output

The parser writes one typed object:

```ts
{
  version: 1,
  repo: { name, framework },
  files: [{ path, folder, name, extension, lines, bytes, hash, fanIn, fanOut }],
  edges: [{ from, to, kind }],
  roles: [{ path, role }],
  routes: [{ path, method, pattern }],
  coverage: { ... }
}
```

Edge kinds are `import`, `re-export`, `dynamic-import`, and `require`. Paths are repository-relative and always use POSIX separators.

Coverage records:

- Files found, parsed, and skipped, with a reason for every skip.
- Ignored directories and why they were ignored.
- For each edge kind: internal, external, excluded, and unresolved counts.
- Examples of unresolved and excluded imports, capped, plus the number not kept.
- Dynamic imports and `require()` calls whose argument was not a literal string.

The coverage report stored in Postgres is read back through the same validator. If it does not add up, the analysis fails rather than drawing a partial map that looks complete.

## Project layout

| Path | Contents |
| --- | --- |
| `src/lib/parser` | Standalone parser, resolver, output types, validation |
| `src/lib/parser/adapters` | Next.js, Express, NestJS, React, fallback |
| `src/lib/graph` | Folding, layout, walks, insights, labels, roles |
| `src/lib/pipeline` | GitHub fetch, archive extraction, stage updates, storage |
| `src/lib/ai` | Client, prompts, explanation cache, classification |
| `src/lib/analyses` | Server reads, server actions, realtime contract, staleness |
| `src/lib/explain` | Explanation targets and content hashes |
| `src/lib/supabase` | Server, browser and admin clients; generated types |
| `src/app` | Dashboard, analysis page, auth pages, shell |
| `src/components` | Canvas, explorer, dashboard, progress, theme |
| `supabase/migrations` | Schema, RLS policies, realtime trigger |
| `scripts` | `parse` and `ingest` command-line entry points |

## Data flow in the app

1. `startAnalysis` parses the URL, upserts the project and the analysis slot, and redirects to `/analyses/<id>`.
2. The run is scheduled with `after()`. It fetches, extracts, parses, labels unidentified files, and stores the result.
3. Each stage writes to the analysis row. A trigger on that table broadcasts the stage, message and status to a private channel.
4. The progress page and dashboard subscribe to the channel. The page catches up with one server read when the socket opens.
5. When the analysis is ready, the same URL renders the map from stored rows.

A run that fails records the stage it died in and the reason. A run that stops without failing goes stale after five minutes and can be re-run from the dashboard or the analysis header.

## Limits

- Public GitHub repositories only. Private repositories would require storing a token, which this version does not do.
- TypeScript and JavaScript only. Other languages are not parsed.
- Express routes are not recovered. They are assembled at runtime from routers and middleware, so the route table stays empty rather than guessing.
- One analysis per repository per organization. Pasting the same URL again opens the existing analysis; re-running is a deliberate action.
- A run is one process, not a queue or a worker. There is no retry queue; a failed run is re-run by hand.
- GitHub archives are capped at 100 MB downloaded and 500 MB extracted.
- Explanations use one pinned model. Changing the model or prompt version invalidates the cache on purpose.
- No scores, grades, severity badges, or review comments. This explains a codebase; it does not review one.

## Development checks

```bash
npx tsc --noEmit
npm run lint
npm run build
npm run parse -- . --out parse-result.json --verify
```

The parser's own output for this repository is a useful smoke test: file count, edge count, folder count, route count, and zero unresolved imports when the repository is healthy.
