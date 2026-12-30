-- Private, owner-operated moderation queue and versioned community acceptance.
-- Idempotent: the deployment workflow runs every upgrade twice.
create schema if not exists private;
-- Keep existing private-schema policies/grants; the two new tables have explicit restrictions.
create table if not exists private.community_consent (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now()
);
alter table private.community_consent add column if not exists age_band text check (age_band in ('13-15','16-17','18+'));
create table if not exists private.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  reported_user_id uuid references auth.users(id) on delete set null,
  target_kind text not null check (target_kind in ('profile','checkin','message','recommendation','party','chat','safety')),
  target_id uuid,
  reason text not null,
  details text not null default '' check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','reviewing','resolved','dismissed')),
  resolved_at timestamptz,
  resolution text
);
create index if not exists community_reports_queue on private.community_reports(status, created_at);
create index if not exists community_reports_rate on private.community_reports(reporter_id, created_at desc);
alter table private.community_reports enable row level security;
alter table private.community_consent enable row level security;
revoke all on private.community_reports, private.community_consent from public, anon, authenticated;

create or replace function public.community_terms_status()
returns text language sql stable security definer set search_path = pg_catalog, public, private as $$
  select version from private.community_consent where user_id = auth.uid() and age_band is not null
$$;
drop function if exists public.accept_community_terms(text);
create or replace function public.accept_community_terms(terms_version text, declared_age_band text)
returns void language plpgsql security definer set search_path = pg_catalog, public, private as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if terms_version is distinct from '2026-12-30' then raise exception 'Update your app to read the current terms'; end if;
  if declared_age_band is null or declared_age_band not in ('13-15','16-17','18+') then raise exception 'Age eligibility required'; end if;
  -- Preserve the original band: a minor cannot promote their account by re-accepting terms.
  insert into private.community_consent(user_id,version,age_band) values(auth.uid(),terms_version,declared_age_band)
  on conflict(user_id) do update set version=excluded.version,accepted_at=now(),age_band=coalesce(private.community_consent.age_band,excluded.age_band);
  if exists(select 1 from private.community_consent where user_id=auth.uid() and age_band <> '18+') then
    update public.profiles set is_public=false where id=auth.uid();
    delete from public.live_locations where user_id=auth.uid();
  end if;
end
$$;

create or replace function public.submit_community_report(target_kind text, target_id uuid, report_reason text, report_details text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare
  me uuid := auth.uid();
  subject uuid;
  receipt uuid;
  allowed boolean := false;
begin
  if me is null then raise exception 'Sign in required'; end if;
  if report_reason is null or report_reason not in ('Harassment or bullying','Hate or discrimination','Sexual or violent content','Child safety concern','Spam or scam','Privacy violation','Other') then raise exception 'Choose a report reason'; end if;
  if char_length(coalesce(report_details,'')) > 1000 then raise exception 'Details are too long'; end if;
  -- Serialize the reporter's submissions so concurrent requests cannot bypass the cap.
  perform pg_advisory_xact_lock(hashtext(me::text));
  if (select count(*) from private.community_reports where reporter_id=me and created_at > now()-interval '1 day') >= 30 then raise exception 'Report limit reached. Use the safety contact for urgent concerns.'; end if;
  case target_kind
    when 'profile' then
      select p.id into subject from public.profiles p where p.id=target_id and not public.has_blocked(p.id, me);
      allowed := found;
    when 'checkin' then
      select c.user_id into subject from public.checkins c join public.profiles p on p.id=c.user_id
      where c.id=target_id and not public.is_blocked(me,c.user_id) and
      (public.are_friends(me,c.user_id) or (c.visibility='public' and p.is_public));
      allowed := found;
    when 'message' then
      select m.sender into subject from public.messages m
      where m.id=target_id and public.chat_member(m.chat_id, me);
      allowed := found;
    when 'recommendation' then
      select r.from_user into subject from public.recommendations r
      where r.id=target_id and r.to_user=me;
      allowed := found;
    when 'party' then
      select p.host into subject from public.parties p where p.id=target_id and public.party_member(p.id,me);
      allowed := found;
    when 'chat' then
      select exists(select 1 from public.chats c where c.id=target_id and c.is_group and public.chat_member(c.id,me)) into allowed;
    when 'safety' then
      allowed := target_id is null;
    else
      raise exception 'Invalid report type';
  end case;
  if not coalesce(allowed,false) or (subject is not null and subject=me) then raise exception 'Content is not available to report'; end if;
  -- Same pending report is idempotent; never expose reporter data to other users.
  select r.id into receipt from private.community_reports r
  where r.reporter_id=me and r.target_kind=submit_community_report.target_kind
    and r.target_id is not distinct from submit_community_report.target_id and r.reason=report_reason and r.status in ('pending','reviewing')
    and r.details=coalesce(trim(report_details),'') limit 1;
  if receipt is not null then return receipt; end if;
  insert into private.community_reports(reporter_id,reported_user_id,target_kind,target_id,reason,details)
  values(me,subject,target_kind,target_id,report_reason,coalesce(trim(report_details),'')) returning id into receipt;
  return receipt;
end
$$;

-- The Storage HTTP API removes both object data and its metadata. The account owner may
-- list their own chat uploads even after leaving the chat, but never anyone else's uploads.
drop policy if exists "read own chat uploads for deletion" on storage.objects;
create policy "read own chat uploads for deletion" on storage.objects for select to authenticated
using (bucket_id='chat' and split_part(name,'/',2)=auth.uid()::text);
create or replace function public.my_storage_paths()
returns table(bucket text,path text) language sql stable security definer set search_path=pg_catalog,public as $$
  select o.bucket_id,o.name from storage.objects o
  where auth.uid() is not null and ((o.bucket_id in ('avatars','ebooks') and split_part(o.name,'/',1)=auth.uid()::text)
    or (o.bucket_id='chat' and split_part(o.name,'/',2)=auth.uid()::text))
  order by o.bucket_id,o.name limit 100
$$;
-- Do not silently discard an identity while its uploaded files still exist.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if exists(select 1 from public.my_storage_paths()) then raise exception 'Remove your uploaded files before account deletion. Update to the latest VibeCheck and try again.'; end if;
  update public.chats set photo_path=null where split_part(photo_path,'/',2)=me::text;
  delete from auth.users where id=me;
end
$$;
revoke all on function public.community_terms_status(),public.accept_community_terms(text,text),public.submit_community_report(text,uuid,text,text),public.my_storage_paths(),public.delete_my_account() from public,anon;
grant execute on function public.community_terms_status(),public.accept_community_terms(text,text),public.submit_community_report(text,uuid,text,text),public.my_storage_paths(),public.delete_my_account() to authenticated;

-- Server-side restrictions for teen and unclassified accounts. These apply even to old clients.
create or replace function public.can_share_live_location() returns boolean language sql stable security definer
set search_path=pg_catalog,private as $$
  select exists(select 1 from private.community_consent where user_id=auth.uid() and age_band='18+' and version='2026-12-30')
$$;
revoke all on function public.can_share_live_location() from public,anon;
grant execute on function public.can_share_live_location() to authenticated;
drop policy if exists "share own location" on public.live_locations;
create policy "share own location" on public.live_locations for insert to authenticated
with check (user_id=auth.uid() and public.can_share_live_location());
drop policy if exists "update own location" on public.live_locations;
create policy "update own location" on public.live_locations for update to authenticated
using (user_id=auth.uid() and public.can_share_live_location())
with check (user_id=auth.uid() and public.can_share_live_location());
-- Remove previously published spots where no adult age band was recorded.
delete from public.live_locations l where not exists (select 1 from private.community_consent c where c.user_id=l.user_id and c.age_band='18+');

create or replace function public.enforce_teen_profile_privacy() returns trigger language plpgsql security definer
set search_path=pg_catalog,private as $$
begin
  if exists(select 1 from private.community_consent where user_id=new.id and age_band in ('13-15','16-17')) then
    new.is_public := false;
  end if;
  return new;
end
$$;
drop trigger if exists enforce_teen_profile_privacy on public.profiles;
create trigger enforce_teen_profile_privacy before insert or update on public.profiles
for each row execute function public.enforce_teen_profile_privacy();
revoke all on function public.enforce_teen_profile_privacy() from public,anon,authenticated;
