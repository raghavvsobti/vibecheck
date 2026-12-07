-- Countries and adventures as their own categories, and typo-tolerant search over saved titles (safe to run again).
alter type public.item_category add value if not exists 'country';
alter type public.item_category add value if not exists 'adventure';

-- Titles someone already saved whose names look like the query ("intersteller" finds "Interstellar").
create or replace function public.search_items(q text, cats public.item_category[] default null, lim int default 20)
returns setof public.items language sql stable set search_path = public, extensions as $$
  select * from items
  where (cats is null or category = any (cats))
    and (title ilike '%' || q || '%' or word_similarity(lower(q), lower(title)) > 0.4)
  order by (lower(title) = lower(q)) desc, word_similarity(lower(q), lower(title)) desc, similarity(lower(q), lower(title)) desc
  limit least(greatest(lim, 1), 50);
$$;
grant execute on function public.search_items(text, public.item_category[], int) to authenticated, service_role;
