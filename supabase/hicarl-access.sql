-- Run once after the configured owner hooks and cloudbreakr.sql in hicarl v2.
-- Keep public.workspace_owner unchanged. Cloudbreakr also uses it for the primary account.
begin;

create table if not exists public.hicarl_backups (
  email text primary key check (email=lower(trim(email)) and length(email)<=254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  grant_id uuid unique not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.hicarl_backups enable row level security;
revoke all on public.hicarl_backups from public,anon,authenticated;
grant select (email,created_at),insert (email),delete on public.hicarl_backups to authenticated;
drop policy if exists "Primary Google account manages backups" on public.hicarl_backups;
create policy "Primary Google account manages backups" on public.hicarl_backups
for all to authenticated using (
  (select auth.jwt()->'workspace_owner')='true'::jsonb
  and (select auth.jwt()#>>'{app_metadata,provider}')='google'
  and email <> lower((select auth.jwt()->>'email'))
);

-- These hooks run with a fixed search path and are callable only by Supabase Auth.
create or replace function public.workspace_before_signup(event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare profile jsonb := event->'user';
begin
  if public.workspace_owner(profile) or (
    profile#>>'{app_metadata,provider}'='google'
    and profile#>'{app_metadata,providers}'='["google"]'::jsonb
    and exists (select 1 from public.hicarl_backups where email=lower(profile->>'email'))
  ) then return '{}'::jsonb; end if;
  return '{"error":{"http_code":403,"message":"This workspace is private."}}'::jsonb;
end;
$$;

create or replace function public.workspace_access_token(event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  claims jsonb := (event->'claims') - 'workspace_owner' - 'workspace_backup';
  backup uuid;
begin
  if coalesce(event->>'authentication_method','') not in ('oauth','token_refresh') then
    raise exception 'This workspace is private.';
  end if;
  if public.workspace_owner(claims) then
    return jsonb_build_object('claims',claims || '{"workspace_owner":true}'::jsonb);
  end if;
  select b.grant_id into backup from public.hicarl_backups b
    join auth.identities i on i.user_id=(event->>'user_id')::uuid and i.provider='google'
      and lower(i.identity_data->>'email')=b.email and i.identity_data->>'email_verified'='true'
    where b.email=lower(claims->>'email') and claims#>>'{app_metadata,provider}'='google'
      and claims#>'{app_metadata,providers}'='["google"]'::jsonb;
  if backup is null then raise exception 'This workspace is private.'; end if;
  return jsonb_build_object('claims',claims || jsonb_build_object('workspace_backup',backup));
end;
$$;
revoke execute on function public.workspace_before_signup(jsonb),public.workspace_access_token(jsonb)
  from public,anon,authenticated;
grant execute on function public.workspace_before_signup(jsonb),public.workspace_access_token(jsonb)
  to supabase_auth_admin;

-- Check the live grant on every protected request. Removing and re-adding an
-- address issues a new grant, so an old token cannot regain access.
create or replace function public.hicarl_backup_active()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.hicarl_backups b
    where b.grant_id::text=auth.jwt()->>'workspace_backup'
      and b.email=lower(auth.jwt()->>'email')
      and auth.jwt()#>>'{app_metadata,provider}'='google'
  );
$$;
revoke execute on function public.hicarl_backup_active() from public,anon;
grant execute on function public.hicarl_backup_active() to authenticated;
drop policy if exists "HiCarl backups manage Cloudbreakr invitations" on cloudbreakr.members;
create policy "HiCarl backups manage Cloudbreakr invitations" on cloudbreakr.members
for all to authenticated using ((select public.hicarl_backup_active()))
with check ((select public.hicarl_backup_active()) and status in ('invited','inactive','revoked'));
notify pgrst, 'reload schema';
commit;
