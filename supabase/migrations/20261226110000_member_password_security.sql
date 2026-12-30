-- Revoke every Supabase Auth refresh token and session row for a user.
-- The function is intentionally executable only by the server-side service_role.
create or replace function public.revoke_user_auth_sessions(p_user_id uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if p_user_id is null then
    raise exception 'INVALID_INPUT';
  end if;

  delete from auth.refresh_tokens where user_id::text = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.revoke_user_auth_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_auth_sessions(uuid) to service_role;

-- lets the Next.js proxy reject an access token whose Auth session was revoked.
create or replace function public.current_auth_session_valid()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.sessions s
    where s.user_id = auth.uid()
      and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  );
$$;

revoke all on function public.current_auth_session_valid() from public, anon;
grant execute on function public.current_auth_session_valid() to authenticated, service_role;
