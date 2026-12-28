-- Upgrade 28 December 2026. Safe to run again.
-- A message notification says which message it is and who wrote it, so the chat shows the text at once when you open it.
create or replace function public.push_job(key text, notice_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare cfg private.push_config;
begin
  select * into cfg from private.push_config;
  if key is distinct from cfg.secret then raise exception 'No'; end if;
  return jsonb_build_object('vapidPublic', cfg.vapid_public, 'vapidPrivate', cfg.vapid_private, 'jobs', coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'url', n.url, 'tag', n.tag, 'message', n.message_id, 'actor', n.actor,
      'token', d.token, 'platform', d.platform, 'p256dh', d.p256dh, 'auth', d.auth))
    from notices n join push_devices d on d.user_id = n.user_id
    where n.id = any (notice_ids) and n.pushed_at is null), '[]'::jsonb));
end;
$$;
revoke all on function public.push_job(text, bigint[]) from public, anon, authenticated;
grant execute on function public.push_job(text, bigint[]) to service_role;
notify pgrst, 'reload schema';
