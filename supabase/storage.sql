-- Run as the project owner before provisioning the private buckets.
-- Existing buckets with these names require review before adopting this policy.
begin;
do $$
begin
  if exists (select from storage.buckets
    where id in ('hicarl','cloudbreakr','portfolio','tools','status')
    and (public or not exists (
      select from pg_policies where schemaname='storage' and tablename='objects'
      and policyname='Hicarl workspace owner files'
    ))) then
    raise exception 'An app bucket already exists. Review its files and access policies before adopting it.';
  end if;
end;
$$;

-- The owner can inspect and create only the named private buckets.
drop policy if exists "Hicarl list app buckets" on storage.buckets;
create policy "Hicarl list app buckets" on storage.buckets for select to authenticated
using (
  id in ('hicarl','cloudbreakr','portfolio','tools','status')
  and (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
);
drop policy if exists "Hicarl create app buckets" on storage.buckets;
create policy "Hicarl create app buckets" on storage.buckets for insert to authenticated
with check (
  id in ('hicarl','cloudbreakr','portfolio','tools','status') and id=name and public=false
  and (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
);
drop policy if exists "Hicarl protect app buckets" on storage.buckets;
create policy "Hicarl protect app buckets" on storage.buckets as restrictive for all to anon,authenticated
using (
  id not in ('hicarl','cloudbreakr','portfolio','tools','status')
  or ((select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
      and (select auth.jwt() #>> '{app_metadata,provider}') = 'google' and public=false)
);

-- Restrictive policy also covers projects with older, broader permissive rules.
drop policy if exists "Hicarl private app files" on storage.objects;
create policy "Hicarl private app files" on storage.objects
as restrictive for all to anon,authenticated
using (
  bucket_id not in ('hicarl','cloudbreakr','portfolio','tools','status')
  or (
    (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
    and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
  )
);
drop policy if exists "Hicarl workspace owner files" on storage.objects;
create policy "Hicarl workspace owner files" on storage.objects
for all to authenticated
using (
  bucket_id in ('hicarl','cloudbreakr','portfolio','tools','status')
  and (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
);
commit;
