/*
  Phase 7 — live progress.

  The progress page subscribes to one channel per analysis. The payload is the
  stage, its message and the status, because those are the three things the page
  draws: it never receives the row, and it never has to interpret a message to
  know the run ended.

  Publishing goes through a trigger on our own table. Nothing is attached to
  Realtime's machinery: this writes a broadcast message, and Realtime delivers
  it to whoever is allowed to listen.
*/
create or replace function public.broadcast_analysis_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'stage', new.stage,
      'message', new.stage_message,
      'status', new.status
    ),
    'stage',
    'analysis:' || new.id::text,
    true
  );

  return null;
end;
$$;

revoke all on function public.broadcast_analysis_stage() from public, anon, authenticated;

/*
  An insert has no OLD row, so the change filter only applies to updates.

  Realtime partitions realtime.messages by day, and it only creates those
  partitions when a client first connects. Until then realtime.send has nowhere
  to insert and fails with a warning rather than an error, so the earliest
  messages of the very first run on a project can be lost. The progress page
  does one catch-up read when its channel goes live for exactly that gap.
*/
create trigger analyses_stage_broadcast_insert
after insert on public.analyses
for each row
execute function public.broadcast_analysis_stage();

create trigger analyses_stage_broadcast_update
after update of stage, stage_message, status on public.analyses
for each row
when (
  new.stage is distinct from old.stage
  or new.stage_message is distinct from old.stage_message
  or new.status is distinct from old.status
)
execute function public.broadcast_analysis_stage();

/*
  The channel pattern is part of the schema, not something the application
  remembers to register. A topic is subscribable only when it names an analysis
  in the caller's organization; the subquery is itself filtered by the analyses
  policy, so the stream is protected exactly like the rows it describes.
*/
create policy analyses_stage_channel on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() like 'analysis:%'
    and exists (
      select 1
      from public.analyses
      where 'analysis:' || analyses.id::text = realtime.topic()
        and analyses.organization_id = coalesce(
          (select auth.jwt() ->> 'org_id'),
          (select auth.jwt() -> 'o' ->> 'id')
        )
    )
  );
