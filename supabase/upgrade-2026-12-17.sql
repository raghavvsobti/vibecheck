-- 17 Dec 2026: fix the feed. The reactions table had (checkin_id, user_id) as its key, which the API reads as a
-- second link between check-ins and profiles. Feed queries that join the two then fail as ambiguous.
-- The key becomes its own id. One reaction per person per check-in still holds through a unique rule.
-- Safe to run more than once.
alter table public.checkin_reactions add column if not exists id uuid not null default gen_random_uuid();
do $$ begin
  if exists (
    select 1 from pg_constraint c
    where c.conrelid = 'public.checkin_reactions'::regclass and c.contype = 'p' and cardinality(c.conkey) > 1
  ) then
    alter table public.checkin_reactions drop constraint checkin_reactions_pkey;
    alter table public.checkin_reactions add primary key (id);
  end if;
end $$;
do $$ begin
  alter table public.checkin_reactions add constraint checkin_reactions_one_each unique (checkin_id, user_id);
exception when duplicate_object or duplicate_table then null; end $$;
notify pgrst, 'reload schema';
