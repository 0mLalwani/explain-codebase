/*
  Phase 7 — the pipeline.

  Analyses are no longer seed data. Delete the seeded projects; their analyses,
  files, edges, routes, roles, explanations and insights cascade. The two
  organizations stay: they mirror real Clerk teams and nothing else creates
  organization rows yet.

  One analysis per repository is a database invariant, not a lookup the
  application remembers to run. A deliberate re-run replaces the row in place.
  The seed had three analyses per project, so this delete has to come first.
*/
delete from public.projects
where id in (
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
);

alter table public.analyses
  add constraint analyses_project_key unique (project_id);

/*
  A run names the stage it is in and says what it is doing. On failure the stage
  is the one it died in, and failure_reason says why. framework is the adapter
  that claimed the repository, stored with the result rather than guessed later.
*/
alter table public.analyses
  add column stage text,
  add column stage_message text,
  add column framework text,
  add constraint analyses_stage_check
    check (stage is null or stage in ('fetch', 'select', 'parse', 'store'));

/*
  Edge kinds are the parser's vocabulary. The phase 2 constraint used different
  spellings, which would have forced a translation in storage and made the
  database's contract disagree with the parser's.

  A file can import and re-export the same target. Those are two real edges, so
  the unique key includes kind; the canvas still draws one line per pair.
*/
alter table public.edges drop constraint edges_kind_check;
alter table public.edges
  add constraint edges_kind_check
    check (kind in ('import', 're-export', 'dynamic-import'));

alter table public.edges drop constraint edges_unique;
alter table public.edges
  add constraint edges_unique
    unique (analysis_id, from_file_id, to_file_id, kind);
