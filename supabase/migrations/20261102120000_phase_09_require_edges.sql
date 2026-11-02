/*
  Phase 9 — CommonJS.

  A require() call is an edge like an import, with its own kind so the parser's
  vocabulary and the database's agree. The phase 7 constraint listed three
  kinds; this adds the fourth.
*/
alter table public.edges drop constraint edges_kind_check;
alter table public.edges
  add constraint edges_kind_check
    check (kind in ('import', 're-export', 'dynamic-import', 'require'));
