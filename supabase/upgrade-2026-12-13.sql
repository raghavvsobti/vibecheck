-- What's hot on the app, and a fix for country and adventure tags (safe to run again).

-- Countries and adventures picked up place tags like "City" from Wikipedia. Clear them so the right ones fill in.
update public.items set genres = '{}' where source in ('country', 'adventure') and not (genres <@ array['Asia', 'Europe', 'Africa', 'North America', 'South America', 'Oceania', 'Air adventure', 'Water adventure', 'Land adventure', 'Snow adventure', 'Air', 'Water', 'Land', 'Snow']);

-- Titles people loved most lately, across everyone on the app. Only counts leave the database, never who.
create or replace function public.hot_items(cats public.item_category[] default null, days int default 14, lim int default 20)
returns table (item_id uuid, people bigint, loved bigint, liked bigint, score bigint)
language sql stable security definer set search_path = public as $$
  select c.item_id,
         count(distinct c.user_id) as people,
         count(*) filter (where c.verdict = 'loved') as loved,
         count(*) filter (where c.verdict = 'liked') as liked,
         sum(case c.verdict when 'loved' then 3 when 'liked' then 2 when 'timepass' then 1 else -1 end) as score
  from checkins c
  join items i on i.id = c.item_id
  where c.created_at > now() - make_interval(days => least(greatest(days, 1), 90))
    and (cats is null or i.category = any (cats))
    and not is_blocked(auth.uid(), c.user_id)
  group by c.item_id
  having sum(case c.verdict when 'loved' then 3 when 'liked' then 2 when 'timepass' then 1 else -1 end) > 0
  order by score desc, people desc
  limit least(greatest(lim, 1), 50);
$$;
revoke all on function public.hot_items(public.item_category[], int, int) from public, anon;
grant execute on function public.hot_items(public.item_category[], int, int) to authenticated;
