-- Hicarl uses public. Keep Supabase-managed auth and storage schemas intact.
begin;
create schema if not exists cloudbreakr;
create schema if not exists portfolio;
create schema if not exists tools;
create schema if not exists status;
revoke all on schema cloudbreakr from public, anon;
grant usage on schema cloudbreakr to authenticated;

-- Move the original table in place, including its indexes and triggers.
do $$
begin
  if exists (select from pg_class where oid=to_regclass('public.cloudbreakr_members')
             and relkind='r') then
    if to_regclass('cloudbreakr.members') is not null then
      raise exception 'Both membership tables exist. Reconcile them before migrating.';
    end if;
    alter table public.cloudbreakr_members set schema cloudbreakr;
    alter table cloudbreakr.cloudbreakr_members rename to members;
  end if;
end;
$$;

create table if not exists cloudbreakr.roles (
  name text primary key check (name in ('member','admin'))
);
insert into cloudbreakr.roles values ('member'),('admin') on conflict do nothing;
create table if not exists cloudbreakr.members (
  email text primary key check (email = lower(trim(email)) and length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  role text not null check (role in ('member','admin')),
  status text not null default 'invited' check (status in ('invited','active','inactive','revoked')),
  created_at timestamptz not null default now()
);
alter table cloudbreakr.members
  add column if not exists google_subject text unique,
  add column if not exists session_id uuid;
do $$
begin
  if not exists (select from pg_constraint where conrelid='cloudbreakr.members'::regclass
      and conname='members_role_fk') then
    alter table cloudbreakr.members add constraint members_role_fk
      foreign key (role) references cloudbreakr.roles(name);
  end if;
end;
$$;

alter table cloudbreakr.members enable row level security;
revoke all on cloudbreakr.members from public, anon, authenticated;
grant select, insert (email, role), update (status)
  on cloudbreakr.members to authenticated;

-- Only the signed, top-level Hicarl owner claim authorizes management.
-- A Cloudbreakr member's role (including admin) grants no rights here.
drop policy if exists "Hicarl owner manages Cloudbreakr invitations" on cloudbreakr.members;
create policy "Hicarl owner manages Cloudbreakr invitations"
on cloudbreakr.members for all to authenticated
using (
  (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
)
with check (
  (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
  and status in ('invited','inactive','revoked')
);

-- Keep the existing PostgREST endpoint and enforce the caller's table policies.
create or replace view public.cloudbreakr_members with (security_invoker=true) as
  select email,role,status,created_at,google_subject,session_id from cloudbreakr.members;
revoke all on public.cloudbreakr_members from public, anon, authenticated;
grant select (email,role,status,created_at), insert (email,role), update (status)
  on public.cloudbreakr_members to authenticated;

create or replace view cloudbreakr.invitations with (security_invoker=true) as
  select email,role,created_at from cloudbreakr.members where status='invited';
create table if not exists cloudbreakr.activity_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  email text not null,
  role text not null,
  previous_status text,
  status text not null
);
alter table cloudbreakr.roles enable row level security;
alter table cloudbreakr.activity_logs enable row level security;
revoke all on cloudbreakr.roles,cloudbreakr.invitations,cloudbreakr.activity_logs
  from public,anon,authenticated;

create or replace function cloudbreakr.log_membership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or (old.status,old.role) is distinct from (new.status,new.role) then
    insert into cloudbreakr.activity_logs(email,role,previous_status,status)
      values(new.email,new.role,old.status,new.status);
  end if;
  return new;
end;
$$;
revoke all on function cloudbreakr.log_membership() from public,anon,authenticated;
create or replace trigger log_membership after insert or update on cloudbreakr.members
  for each row execute function cloudbreakr.log_membership();
notify pgrst, 'reload schema';
commit;
