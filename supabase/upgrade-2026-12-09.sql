-- Per check-in switches: show in Feed, and alert friends (safe to run again).
alter table public.checkins add column if not exists in_feed boolean not null default true;
alter table public.checkins add column if not exists notify boolean not null default false;
create index if not exists checkins_notify on public.checkins (created_at desc) where notify;

-- When you watched, read, played or visited it, and who you were with.
alter table public.checkins add column if not exists done_on date;
alter table public.checkins add column if not exists with_ids uuid[] not null default '{}';
alter table public.checkins add column if not exists with_text text;
