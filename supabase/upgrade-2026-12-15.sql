-- Matches: things both you and a friend have saved and not done yet.
-- Lists stay private. This only tells you about an item you saved yourself.
create or replace function public.list_matches() returns table (friend_id uuid, item_id uuid, saved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select theirs.user_id, theirs.item_id, greatest(mine.created_at, theirs.created_at)
  from public.list_items mine
  join public.list_items theirs on theirs.item_id = mine.item_id and theirs.user_id <> mine.user_id
  where mine.user_id = auth.uid()
    and mine.done_at is null and theirs.done_at is null
    and public.are_friends(auth.uid(), theirs.user_id)
    and not public.is_blocked(auth.uid(), theirs.user_id)
  order by 3 desc
  limit 20;
$$;
revoke all on function public.list_matches() from public, anon;
grant execute on function public.list_matches() to authenticated;
