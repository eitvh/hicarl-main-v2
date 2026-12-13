-- Safe to reapply after member-status.sql and the existing Cloudbreakr login setup.
-- This changes no login keys. Existing active memberships remain unlimited.
begin;
set local timezone='UTC';
do $$
begin
  if to_regclass('cloudbreakr_private.settings') is null or
     to_regprocedure('public.cloudbreakr_access(text,text,text,uuid)') is null then
    raise exception 'Complete the Cloudbreakr Google login setup first.';
  end if;
end;
$$;
alter table cloudbreakr.members
  drop constraint if exists members_status_check,
  add constraint members_status_check check (status in ('active','invited','inactive','revoked','expired')),
  add column if not exists access_duration text not null default 'forever',
  add column if not exists invite_expires_at timestamptz,
  add column if not exists access_started_at timestamptz,
  add column if not exists access_ends_at timestamptz,
  add column if not exists revision bigint not null default 1;

-- Older rows have no resend history. Their creation time is the only recorded invitation time.
update cloudbreakr.members set invite_expires_at=created_at+interval '168 hours'
where status='invited' and invite_expires_at is null;
alter table cloudbreakr.members alter column invite_expires_at set default (now()+interval '168 hours');

create or replace function cloudbreakr_private.duration_end(started timestamptz, duration text)
returns timestamptz language plpgsql set search_path='' set timezone='UTC' as $$
begin
  case duration
    when 'forever' then return null;
    when 'week' then return started+interval '7 days';
    when 'month' then return started+interval '1 month';
    when 'quarter' then return started+interval '3 months';
    when 'year' then return started+interval '1 year';
    else
      if duration ~ '^[1-9][0-9]{0,3}$' then
        return started+make_interval(days=>duration::int);
      end if;
      raise invalid_parameter_value using message='Invalid access duration';
  end case;
end;
$$;
revoke all on function cloudbreakr_private.duration_end(timestamptz,text) from public,anon,authenticated;

create or replace function cloudbreakr_private.membership_dates()
returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    new.revision:=old.revision+1;
    if old.status='invited' and new.status='active' then
      new.invite_expires_at:=null;
      if new.access_duration<>'custom' then
        new.access_started_at:=statement_timestamp();
        new.access_ends_at:=cloudbreakr_private.duration_end(new.access_started_at,new.access_duration);
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function cloudbreakr_private.membership_dates() from public,anon,authenticated;
create or replace trigger membership_dates before update on cloudbreakr.members
for each row execute function cloudbreakr_private.membership_dates();

create or replace function cloudbreakr_private.expire_members(target text default null)
returns void language sql security definer set search_path='' as $$
  update cloudbreakr.members
    set status=case when status='invited' then 'expired' else 'inactive' end
    where (target is null or email=target) and
      ((status='invited' and invite_expires_at<=statement_timestamp()) or
       (status='active' and access_ends_at<=statement_timestamp()));
$$;
revoke all on function cloudbreakr_private.expire_members(text) from public,anon,authenticated;
select cloudbreakr_private.expire_members();

-- The directory and login enforce deadlines immediately, even between scheduled sweeps.
grant select(access_duration,invite_expires_at,access_started_at,access_ends_at,revision)
on cloudbreakr.members to authenticated;
create or replace view public.cloudbreakr_directory with (security_invoker=true) as
select email,role,created_at,access_duration,invite_expires_at,access_started_at,access_ends_at,revision,
  case when status='invited' and invite_expires_at<=statement_timestamp() then 'expired'
       when status='active' and access_ends_at<=statement_timestamp() then 'inactive'
       when status='active' and access_started_at>statement_timestamp() then 'scheduled'
       else status end as status
from cloudbreakr.members;
revoke all on public.cloudbreakr_directory from public,anon,authenticated;
grant select on public.cloudbreakr_directory to authenticated;

-- Restrict writes to validated transitions. Never expose session or Google identifiers.
revoke insert(email,role),update(status) on public.cloudbreakr_members from authenticated;
revoke insert(email,role),update(status) on cloudbreakr.members from authenticated;
-- Replace the previous five-argument signature rather than overloading it in PostgREST.
drop function if exists public.manage_cloudbreakr_member(text,text,bigint,text,text);
create or replace function public.manage_cloudbreakr_member(
  operation text, account_email text, expected_revision bigint default null,
  new_role text default null, duration text default null,
  start_on date default null, end_on date default null
) returns setof public.cloudbreakr_directory
language plpgsql security definer set search_path='' as $$
declare
  target text := lower(trim(account_email));
  m cloudbreakr.members%rowtype;
  allowed boolean := false;
  stamp timestamptz := statement_timestamp();
  starts timestamptz;
  ends timestamptz;
begin
  if auth.jwt() #>> '{app_metadata,provider}' is distinct from 'google' then
    raise insufficient_privilege;
  end if;
  if auth.jwt()->'workspace_owner'='true'::jsonb then
    allowed:=true;
  elsif to_regprocedure('public.hicarl_backup_active()') is not null then
    allowed:=public.hicarl_backup_active();
  end if;
  if allowed is not true then raise insufficient_privilege; end if;

  if operation in ('invite','edit') then
    if new_role is null or new_role not in ('member','admin') then raise invalid_parameter_value; end if;
    if duration='custom' then
      if start_on is null or end_on is null or not isfinite(start_on) or not isfinite(end_on)
         or start_on>end_on or end_on<(stamp at time zone 'Asia/Kuala_Lumpur')::date
         or start_on<date '0001-01-01' or end_on>date '9999-12-31' then
        raise invalid_parameter_value using message='Invalid access dates';
      end if;
      starts:=start_on::timestamp at time zone 'Asia/Kuala_Lumpur';
      ends:=(end_on+1)::timestamp at time zone 'Asia/Kuala_Lumpur';
    else
      perform cloudbreakr_private.duration_end(stamp,duration);
    end if;
  end if;
  if operation='invite' then
    insert into cloudbreakr.members(email,role,access_duration,invite_expires_at,access_started_at,access_ends_at)
      values(target,new_role,duration,least(stamp+interval '168 hours',ends),starts,ends);
  else
    select * into m from cloudbreakr.members where email=target for update;
    if not found or m.revision is distinct from expected_revision then return; end if;
    perform cloudbreakr_private.expire_members(target);
    select * into m from cloudbreakr.members where email=target;
    if operation='edit' then
      update cloudbreakr.members set role=new_role,access_duration=duration,
        invite_expires_at=case when m.status='invited' then least(m.invite_expires_at,ends)
          else m.invite_expires_at end,
        access_started_at=case
          when duration='custom' then starts
          when duration=m.access_duration then m.access_started_at
          when m.status='active' then stamp end,
        access_ends_at=case
          when duration='custom' then ends
          when duration=m.access_duration then m.access_ends_at
          when m.status='active' then cloudbreakr_private.duration_end(stamp,duration) end
      where email=target;
    elsif operation='deactivate' and m.status='active' then
      update cloudbreakr.members set status='inactive' where email=target;
    elsif operation='revoke' and m.status<>'revoked' then
      update cloudbreakr.members set status='revoked',invite_expires_at=null where email=target;
    elsif (operation='resend' and m.status in ('invited','expired'))
       or (operation='resume' and m.status='inactive')
       or (operation='reinvite' and m.status='revoked') then
      if m.access_duration='custom' then
        if m.access_ends_at<=stamp then
          raise invalid_parameter_value using message='Update the custom dates before restoring access';
        end if;
        starts:=m.access_started_at;
        ends:=m.access_ends_at;
      end if;
      update cloudbreakr.members set status='invited',invite_expires_at=least(stamp+interval '168 hours',ends),
        access_started_at=starts,access_ends_at=ends where email=target;
    else
      return;
    end if;
  end if;
  return query select * from public.cloudbreakr_directory where email=target;
end;
$$;
revoke all on function public.manage_cloudbreakr_member(text,text,bigint,text,text,date,date) from public,anon,authenticated;
grant execute on function public.manage_cloudbreakr_member(text,text,bigint,text,text,date,date) to authenticated;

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

  perform cloudbreakr_private.expire_members(email_key);
  if current_session is null then
    update cloudbreakr.members
      set status='active',google_subject=google_id,session_id=gen_random_uuid()
      where email=email_key and status='invited' and invite_expires_at>statement_timestamp()
      returning * into member;
  end if;
  if member.session_id is null then
    select * into member from cloudbreakr.members
      where email=email_key and status='active' and google_subject=google_id
      and (access_ends_at is null or access_ends_at>statement_timestamp())
      and session_id is not null and (current_session is null or current_session=session_id);
  end if;
  if member.session_id is null then return null; end if;
  -- Early sign-in accepts the invitation but issues no session until the start date.
  if member.access_started_at>statement_timestamp() then
    if current_session is not null then return null; end if;
    return jsonb_build_object('scheduled_for',(member.access_started_at at time zone 'Asia/Kuala_Lumpur')::date);
  end if;
  return jsonb_build_object('role',member.role,'id',member.session_id);
end;
$$;
revoke all on function public.cloudbreakr_access(text,text,text,uuid) from public, authenticated, anon;
grant execute on function public.cloudbreakr_access(text,text,text,uuid) to anon;

-- Supabase Cron materialises status changes even when nobody is using the site.
do $$
begin
  if exists (select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('cloudbreakr-expire-members','* * * * *',
      'select cloudbreakr_private.expire_members()');
  else
    raise notice 'Schedule cloudbreakr_private.expire_members() every minute on this host.';
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
