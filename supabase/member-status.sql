-- Upgrade an existing Cloudbreakr installation without changing the login key.
begin;
-- The original public table may have kept its constraint name after the move.
alter table cloudbreakr.members
  drop constraint if exists cloudbreakr_members_status_check,
  drop constraint if exists members_status_check,
  add constraint members_status_check check (status in ('active','invited','inactive','revoked'));

alter policy "Hicarl owner manages Cloudbreakr invitations" on cloudbreakr.members
with check (
  (select auth.jwt() -> 'workspace_owner') = 'true'::jsonb
  and (select auth.jwt() #>> '{app_metadata,provider}') = 'google'
  and status in ('invited','inactive','revoked')
);

do $$
begin
  if exists (select from pg_policies where schemaname='cloudbreakr' and tablename='members'
             and policyname='HiCarl backups manage Cloudbreakr invitations') then
    alter policy "HiCarl backups manage Cloudbreakr invitations" on cloudbreakr.members
      with check ((select public.hicarl_backup_active()) and status in ('invited','inactive','revoked'));
  end if;
end;
$$;
commit;
