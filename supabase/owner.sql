-- Replace owner@example.invalid in a private copy before running in SQL Editor.
-- Enable both Postgres hooks in Authentication > Hooks after running this.
begin;

create or replace function public.workspace_owner(profile jsonb)
returns boolean language sql immutable security invoker set search_path = ''
as $$
  select coalesce(
    lower(profile->>'email') = 'owner@example.invalid'
    and profile #>> '{app_metadata,provider}' = 'google'
    and profile #> '{app_metadata,providers}' = '["google"]'::jsonb,
    false
  );
$$;

create or replace function public.workspace_before_signup(event jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
begin
  if public.workspace_owner(event->'user') then
    return '{}'::jsonb;
  end if;
  return '{"error":{"http_code":403,"message":"This workspace is private."}}'::jsonb;
end;
$$;

create or replace function public.workspace_access_token(event jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
begin
  if not public.workspace_owner(event->'claims')
     or coalesce(event->>'authentication_method','') not in ('oauth','token_refresh') then
    raise exception 'This workspace is private.';
  end if;
  return jsonb_build_object('claims',
    jsonb_set(event->'claims','{workspace_owner}','true'::jsonb));
end;
$$;

revoke execute on function public.workspace_owner(jsonb),
  public.workspace_before_signup(jsonb), public.workspace_access_token(jsonb)
  from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.workspace_owner(jsonb),
  public.workspace_before_signup(jsonb), public.workspace_access_token(jsonb)
  to supabase_auth_admin;
commit;
