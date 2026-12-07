-- Creating a party failed with a row-level security error: the insert reads the new row back,
-- and the member check cannot see a row from the same statement. The host check can.
drop policy if exists "party visible to members" on public.parties;
create policy "party visible to members" on public.parties for select to authenticated
  using (host = auth.uid() or party_member(id, auth.uid()));
