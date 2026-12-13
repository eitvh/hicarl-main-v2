-- Run after owner.sql and cloudbreakr.sql in hicarl v2.
-- Save the returned key in Cloudbreakr only. Rerunning rotates it.
begin;

create schema if not exists cloudbreakr_private;
revoke all on schema cloudbreakr_private from public, anon, authenticated;
create table if not exists cloudbreakr_private.settings (
  singleton boolean primary key default true check (singleton),
  key_hash bytea not null,
  owner_subject text
);
alter table cloudbreakr_private.settings enable row level security;
revoke all on cloudbreakr_private.settings from public, anon, authenticated;

create or replace function cloudbreakr_private.reset_membership()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> 'active' then
    new.session_id := null;
    new.google_subject := null;
  end if;
  return new;
end;
$$;
create or replace trigger reset_cloudbreakr_membership before update of status
on cloudbreakr.members for each row execute function cloudbreakr_private.reset_membership();

-- Only the Cloudbreakr server has the independent, scoped API key.
create or replace function public.cloudbreakr_access(
  server_key text, account_email text, google_id text, current_session uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  email_key text := lower(trim(account_email));
  owner_id text;
  member cloudbreakr.members%rowtype;
begin
  select owner_subject into owner_id from cloudbreakr_private.settings
    where key_hash = sha256(convert_to(server_key, 'UTF8'));
  if not found or nullif(google_id,'') is null or nullif(email_key,'') is null then
    raise insufficient_privilege;
  end if;

  if public.workspace_owner(jsonb_build_object('email',email_key,
      'app_metadata',jsonb_build_object('provider','google','providers',jsonb_build_array('google')))) then
    if owner_id is null and current_session is null then
      update cloudbreakr_private.settings set owner_subject=google_id
        where owner_subject is null returning owner_subject into owner_id;
    end if;
    if owner_id = google_id then return jsonb_build_object('role','owner','id',null); end if;
    return null;
  end if;

  if current_session is null then
    update cloudbreakr.members
      set status='active',google_subject=google_id,session_id=gen_random_uuid()
      where email=email_key and status='invited'
      returning * into member;
  end if;
  if member.session_id is null then
    select * into member from cloudbreakr.members
      where email=email_key and status='active' and google_subject=google_id
      and session_id is not null and (current_session is null or current_session=session_id);
  end if;
  if member.session_id is null then return null; end if;
  return jsonb_build_object('role',member.role,'id',member.session_id);
end;
$$;
revoke all on function public.cloudbreakr_access(text,text,text,uuid) from public, authenticated, anon;
grant execute on function public.cloudbreakr_access(text,text,text,uuid) to anon;
with generated_key as materialized (
  select gen_random_uuid()::text || gen_random_uuid()::text as cloudbreakr_access_key
), saved as (
  insert into cloudbreakr_private.settings(key_hash)
    select sha256(convert_to(cloudbreakr_access_key,'UTF8')) from generated_key
    on conflict (singleton) do update set key_hash=excluded.key_hash
    returning singleton
)
select cloudbreakr_access_key from generated_key cross join saved;
commit;
