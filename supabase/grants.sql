-- Run this once if the app says "permission denied" or cannot load your profile.
-- Supabase projects created after 30 May 2026 need these grants. Safe to run more than once.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
