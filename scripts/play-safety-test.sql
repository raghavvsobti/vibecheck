-- Run only against the ephemeral CI database after schema and upgrades.
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','reporter@example.invalid'),('00000000-0000-0000-0000-0000000000a2','reported@example.invalid');
insert into public.profiles(id,handle,display_name,is_public) values
('00000000-0000-0000-0000-0000000000a1','reporter','Reporter',false),
('00000000-0000-0000-0000-0000000000a2','reported','Reported',true)
on conflict(id) do update set is_public=excluded.is_public;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}',true);
set local role authenticated;
do $$
declare a uuid; b uuid;
begin
  if public.community_terms_status() is not null then raise exception 'Unexpected prior consent'; end if;
  perform public.accept_community_terms('2026-12-30','13-15');
  if public.can_share_live_location() then raise exception 'Teen live location enabled'; end if;
  perform public.accept_community_terms('2026-12-30','18+');
  if public.can_share_live_location() then raise exception 'Teen self-promotion allowed'; end if;
  update public.profiles set is_public=true where id=auth.uid();
  if (select is_public from public.profiles where id=auth.uid()) then raise exception 'Teen public profile enabled'; end if;
  begin
    insert into public.live_locations(user_id,lat,lon) values(auth.uid(),1,1);
    raise exception 'Teen direct location insert accepted';
  exception when insufficient_privilege then null;
  end;
  if public.community_terms_status() <> '2026-12-30' then raise exception 'Consent not stored'; end if;
  a := public.submit_community_report('profile','00000000-0000-0000-0000-0000000000a2','Harassment or bullying','test');
  b := public.submit_community_report('profile','00000000-0000-0000-0000-0000000000a2','Harassment or bullying','test');
  if a is null or a is distinct from b then raise exception 'Report idempotency failed'; end if;
  begin
    perform public.submit_community_report('profile','00000000-0000-0000-0000-0000000000a1','Other','self');
    raise exception 'Self report accepted';
  exception when others then
    if sqlerrm='Self report accepted' then raise; end if;
  end;
  begin
    perform public.submit_community_report('message','00000000-0000-0000-0000-000000000099','Other','hidden');
    raise exception 'Missing message accepted';
  exception when others then
    if sqlerrm='Missing message accepted' then raise; end if;
  end;
  if has_table_privilege('authenticated',(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname='community_reports'),'SELECT') then raise exception 'Private report schema exposed'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from private.community_reports where reporter_id='00000000-0000-0000-0000-0000000000a1') <> 1 then raise exception 'Wrong report count'; end if;
end $$;
