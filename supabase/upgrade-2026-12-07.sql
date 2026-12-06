-- Genres for every title (safe to run again).
-- Genres on items, for genre filters in Feed, Search and profile history. Safe to run more than once.
alter table public.items add column if not exists genres text[] not null default '{}';
create index if not exists items_genres on public.items using gin (genres);
