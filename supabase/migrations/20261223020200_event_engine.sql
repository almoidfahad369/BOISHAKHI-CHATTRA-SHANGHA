-- ============================================================
-- Football, badminton and general scoring. Events are only ever added: an undo is a new row that
-- points at the event it cancels, and the score is worked out again from what is left.
-- ============================================================
alter table public.matches
  add column phase text not null default 'not_started', add column period int not null default 0,
  add column clock_started_at timestamptz, add column clock_seconds int not null default 0, add column stoppage_minutes int not null default 0,
  add column live_state jsonb not null default '{}', add column is_locked boolean not null default false;

create table public.match_scorers (
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  level text not null default 'primary' check (level in ('primary', 'read_only')),
  assigned_by uuid references public.users (id) on delete set null, created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
create unique index match_scorers_one_primary on public.match_scorers (match_id) where level = 'primary';
create index match_scorers_user_idx on public.match_scorers (user_id);

create table public.score_audit (
  id bigint generated always as identity primary key,
  match_id uuid references public.matches (id) on delete set null, tournament_id uuid references public.tournaments (id) on delete set null,
  action text not null, old_value jsonb, new_value jsonb, reason text,
  changed_by uuid references public.users (id) on delete set null, created_at timestamptz not null default now()
);
create index score_audit_match_idx on public.score_audit (match_id, created_at desc);
create function public.log_score(p_action text, p_match uuid, p_old jsonb, p_new jsonb, p_reason text) returns void
language sql security definer set search_path = '' as $$
  insert into public.score_audit (action, match_id, tournament_id, old_value, new_value, reason, changed_by)
  values (p_action, p_match, (select tournament_id from public.matches where id = p_match), p_old, p_new, nullif(trim(p_reason), ''), (select id from public.users where id = auth.uid()));
$$;

-- ---------- the event log ----------
drop trigger match_events_score on public.match_events; drop function public.sync_football_score();
drop policy match_events_write on public.match_events;
alter table public.match_events drop constraint match_events_kind_check, alter column team_id drop not null, alter column minute set default 0,
  add column client_uuid uuid not null default gen_random_uuid(), add column period int not null default 1, add column assist_id uuid references public.tournament_players (id) on delete set null,
  add column value int not null default 1 check (value between 0 and 60), add column revises_id bigint references public.match_events (id) on delete cascade,
  add column reason text, add column occurred_at timestamptz not null default now(), add column created_by uuid references public.users (id) on delete set null default auth.uid(),
  add constraint match_events_kind_check check (kind in ('goal', 'penalty', 'own_goal', 'penalty_missed', 'yellow', 'red', 'substitution', 'period_start', 'period_end', 'clock_pause', 'clock_resume', 'stoppage', 'point', 'server', 'revision')),
  add constraint match_events_client_key unique (match_id, client_uuid), add check ((kind = 'revision') = (revises_id is not null));
create unique index match_events_revised_once on public.match_events (revises_id) where revises_id is not null;
create view public.match_events_active with (security_invoker = on) as
select e.* from public.match_events e where e.kind <> 'revision' and not exists (select 1 from public.match_events r where r.revises_id = e.id);

create function public.match_events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Removing a whole match or a player record may still clean up its rows.
  if pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  raise exception 'APPEND_ONLY';
end $$;
create trigger match_events_append_only before update or delete on public.match_events for each row execute function public.match_events_append_only();

-- ---------- who may score ----------
create function public.match_level(p_match uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.has_permission('scoring.manage') then 'manage'
    when public.has_permission('matches.score') then (select level from public.match_scorers where match_id = p_match and user_id = auth.uid()) end;
$$;
create function public.require_match_scorer(p_match uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.match_level(p_match), '') not in ('manage', 'primary') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if exists (select 1 from public.matches where id = p_match and is_locked) then raise exception 'MATCH_LOCKED'; end if;
end $$;
create function public.assign_match_scorer(p_match uuid, p_user uuid, p_level text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('tournaments.manage');
  if p_level not in ('primary', 'read_only', 'none') then raise exception 'INVALID_INPUT'; end if;
  if p_level <> 'none' and not exists (select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id join public.users u on u.id = ur.user_id and u.is_active where ur.user_id = p_user and rp.permission in ('matches.score', 'scoring.manage')) then raise exception 'NOT_A_SCORER'; end if;
  delete from public.match_scorers where match_id = p_match and (user_id = p_user or (p_level = 'primary' and level = 'primary'));
  if p_level <> 'none' then insert into public.match_scorers (match_id, user_id, level, assigned_by) values (p_match, p_user, p_level, auth.uid()); end if;
  perform public.log_score('scorer_assigned', p_match, null, jsonb_build_object('user', p_user, 'level', p_level), null);
end $$;

-- Roles are readable only by whoever manages them, so tournament admins get just the names they may assign.
create function public.match_scorer_choices() returns table (id uuid, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_permission('tournaments.manage');
  return query select u.id, coalesce(nullif(u.full_name, ''), u.email::text, u.mobile::text) from public.users u
    where u.is_active and exists (select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id where ur.user_id = u.id and rp.permission in ('matches.score', 'scoring.manage')) order by 2;
end $$;

-- ---------- the projection: events in, score out ----------
create function public.match_project(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; t public.tournaments; v_engine text; e record; a int := 0; b int := 0; pa int := 0; pb int := 0; sa int := 0; sb int := 0; v_side text;
  v_phase text := 'not_started'; v_period int := 0; v_open boolean := false; v_run timestamptz; v_secs int := 0; v_stop int := 0; v_sets jsonb := '[]'; v_server uuid; v_winner text; v_half int; v_at timestamptz; v_state jsonb := '{}'; v_break boolean := false;
begin
  select * into m from public.matches where id = p_match; select * into t from public.tournaments where id = m.tournament_id; select engine into v_engine from public.sports where key = t.sport_key;
  for e in select * from public.match_events_active where match_id = p_match order by id loop
    v_side := case when e.team_id = m.team_a_id then 'a' when e.team_id = m.team_b_id then 'b' end; v_at := e.occurred_at;
    if v_engine = 'badminton' then
      if e.kind = 'server' then v_server := e.team_id;
      elsif e.kind = 'point' and v_winner is null then
        if v_break or v_period = 0 then v_period := v_period + 1; pa := 0; pb := 0; v_break := false; end if;
        if v_side = 'a' then pa := pa + 1; else pb := pb + 1; end if;
        v_server := e.team_id; v_phase := 'playing';
        if (greatest(pa, pb) >= t.game_points and abs(pa - pb) >= 2) or greatest(pa, pb) >= t.point_cap then
          v_sets := v_sets || jsonb_build_object('a', pa, 'b', pb); if pa > pb then a := a + 1; else b := b + 1; end if;
          v_break := true; v_phase := 'game_break';
          if greatest(a, b) > t.best_of / 2 then v_winner := case when a > b then 'a' else 'b' end; v_phase := 'over'; end if;
        elsif greatest(pa, pb) = (t.game_points + 1) / 2 and (case when v_side = 'a' then pa else pb end) = (t.game_points + 1) / 2 and least(pa, pb) < (t.game_points + 1) / 2 then v_phase := 'interval';
        end if;
      end if;
      continue;
    end if;
    -- Football and general sports share periods and a clock.
    case e.kind
      when 'period_start' then
        v_period := e.period; v_open := true; v_run := v_at; v_stop := 0; v_phase := 'playing'; pa := 0; pb := 0;
        if v_engine = 'football' then v_half := t.half_minutes * 60; v_secs := case v_period when 1 then 0 when 2 then v_half when 3 then 2 * v_half when 4 then 2 * v_half + 900 else 2 * v_half + 1800 end; end if;
        if v_engine = 'football' and v_period = 5 then v_run := null; v_phase := 'penalties'; end if;
      when 'period_end' then
        if v_run is not null then v_secs := v_secs + extract(epoch from v_at - v_run)::int; end if;
        v_run := null; v_open := false; v_phase := case when v_engine = 'football' and v_period in (2, 4, 5) then 'over' else 'break' end;
        if v_engine = 'generic' then v_sets := v_sets || jsonb_build_object('a', pa, 'b', pb); if t.score_by_sets then if pa > pb then a := a + 1; elsif pb > pa then b := b + 1; end if; end if; end if;
      when 'clock_pause' then if v_run is not null then v_secs := v_secs + extract(epoch from v_at - v_run)::int; v_run := null; end if;
      when 'clock_resume' then if v_run is null and v_open and v_phase <> 'penalties' then v_run := v_at; end if;
      when 'stoppage' then v_stop := e.value;
      when 'goal', 'penalty', 'own_goal' then
        if e.kind = 'own_goal' then v_side := case v_side when 'a' then 'b' else 'a' end; end if;
        if v_phase = 'penalties' then if v_side = 'a' then sa := sa + 1; else sb := sb + 1; end if;
        elsif v_side = 'a' then a := a + 1; else b := b + 1; end if;
      when 'point' then
        if v_side = 'a' then pa := pa + e.value; else pb := pb + e.value; end if;
        if not t.score_by_sets then if v_side = 'a' then a := a + e.value; else b := b + e.value; end if; end if;
      else null;
    end case;
  end loop;
  if v_engine = 'badminton' then
    if v_period > 0 and not v_break then v_sets := v_sets || jsonb_build_object('a', pa, 'b', pb); end if;
    v_state := jsonb_build_object('a', case when v_break and v_winner is null then 0 else pa end, 'b', case when v_break and v_winner is null then 0 else pb end, 'server', v_server, 'winner', v_winner, 'game', v_period + case when v_break and v_winner is null then 1 else 0 end);
  elsif v_engine = 'football' then v_state := case when v_period = 5 then jsonb_build_object('shootout', jsonb_build_object('a', sa, 'b', sb)) else '{}' end;
  else
    if v_open then v_sets := v_sets || jsonb_build_object('a', pa, 'b', pb); end if;
    v_state := jsonb_build_object('a', pa, 'b', pb);
  end if;
  update public.matches set score_a = a, score_b = b, sets = v_sets, phase = v_phase, period = v_period, clock_started_at = v_run, clock_seconds = v_secs, stoppage_minutes = v_stop, live_state = v_state where id = p_match;
end $$;

create function public.match_snapshot(p_match uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', status, 'phase', phase, 'period', period, 'score_a', score_a, 'score_b', score_b, 'sets', sets, 'live_state', live_state, 'clock_started_at', clock_started_at, 'clock_seconds', clock_seconds, 'is_locked', is_locked,
    'last_event', (select max(id) from public.match_events where match_id = p_match)) from public.matches where id = p_match;
$$;

-- Payload: client_uuid, kind, team_id, player_id, assist_id, minute, period, value, at (when it happened on the phone).
create function public.match_record_event(p_match uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches; t public.tournaments; v_engine text; k text := p ->> 'kind'; v_uuid uuid := (p ->> 'client_uuid')::uuid; v_team uuid := nullif(p ->> 'team_id', '')::uuid; v_player uuid := nullif(p ->> 'player_id', '')::uuid; v_assist uuid := nullif(p ->> 'assist_id', '')::uuid;
  v_last timestamptz; v_at timestamptz; v_open boolean; v_period int; v_value int := coalesce((p ->> 'value')::int, 1); v_minute int;
begin
  perform public.require_match_scorer(p_match);
  select * into m from public.matches where id = p_match for update; select * into t from public.tournaments where id = m.tournament_id; select engine into v_engine from public.sports where key = t.sport_key;
  if v_uuid is null or k is null then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from public.match_events where match_id = p_match and client_uuid = v_uuid) then return public.match_snapshot(p_match); end if;
  if m.status <> 'live' then raise exception 'MATCH_NOT_LIVE'; end if;
  if not (case v_engine when 'football' then k in ('goal', 'penalty', 'own_goal', 'penalty_missed', 'yellow', 'red', 'substitution', 'period_start', 'period_end', 'clock_pause', 'clock_resume', 'stoppage')
    when 'badminton' then k in ('point', 'server') when 'generic' then k in ('point', 'period_start', 'period_end', 'clock_pause', 'clock_resume') else false end) then raise exception 'INVALID_INPUT'; end if;
  if k in ('goal', 'penalty', 'own_goal', 'penalty_missed', 'yellow', 'red', 'substitution', 'point', 'server') and (v_team is null or v_team not in (m.team_a_id, m.team_b_id)) then raise exception 'TEAM_MISMATCH'; end if;
  if k = 'substitution' and (v_player is null or v_assist is null) then raise exception 'SELECT_PLAYERS'; end if;
  if v_player = v_assist then raise exception 'SAME_PLAYER'; end if;
  perform public.assert_in_team(v_player, v_team); perform public.assert_in_team(v_assist, v_team);
  v_open := m.phase in ('playing', 'penalties'); v_period := greatest(m.period, 1);
  if v_engine = 'badminton' and m.phase = 'over' then raise exception 'RESULT_READY'; end if;
  if v_engine = 'badminton' then v_period := coalesce((m.live_state ->> 'game')::int, 1);
  elsif k = 'period_start' then
    v_period := coalesce((p ->> 'period')::int, m.period + 1);
    if v_open then raise exception 'PERIOD_OPEN'; end if;
    if v_period <> m.period + 1 and not (v_engine = 'football' and m.period = 2 and v_period = 5) then raise exception 'INVALID_INPUT'; end if;
    if v_period > 15 or (v_engine = 'football' and v_period > 5) then raise exception 'INVALID_INPUT'; end if;
  elsif k in ('goal', 'penalty', 'own_goal', 'penalty_missed', 'point', 'period_end', 'clock_pause', 'clock_resume', 'stoppage') and not v_open then raise exception 'PERIOD_NOT_STARTED';
  end if;
  if k = 'point' and (v_value < 1 or v_value > 10 or (v_engine = 'badminton' and v_value <> 1)) then raise exception 'INVALID_INPUT'; end if;
  -- An offline phone reports when things happened; the time can never run ahead of the server or behind the previous event.
  select max(occurred_at) into v_last from public.match_events where match_id = p_match;
  v_at := greatest(least(coalesce((p ->> 'at')::timestamptz, now()), now()), v_last, m.started_at);
  v_minute := least(130, greatest(0, coalesce((p ->> 'minute')::int, case when m.phase = 'not_started' then 0 else (m.clock_seconds + coalesce(extract(epoch from v_at - m.clock_started_at), 0)::int) / 60 + 1 end)));
  insert into public.match_events (match_id, tournament_id, team_id, player_id, assist_id, kind, minute, period, value, client_uuid, occurred_at)
  values (p_match, m.tournament_id, v_team, v_player, v_assist, k, v_minute, v_period, v_value, v_uuid, v_at);
  perform public.match_project(p_match);
  return public.match_snapshot(p_match);
end $$;

create function public.match_undo_event(p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.matches; e public.match_events; v_window int;
begin
  perform public.require_match_scorer(p_match); perform public.bpl_need_reason(p_reason);
  select * into m from public.matches where id = p_match for update;
  select x.* into e from public.match_events x where x.match_id = p_match and x.kind <> 'revision' and not exists (select 1 from public.match_events r where r.revises_id = x.id) order by x.id desc limit 1;
  if e.id is null or m.status not in ('live', 'completed') then raise exception 'NOTHING_TO_UNDO'; end if;
  select undo_window_minutes into v_window from public.tournaments where id = m.tournament_id;
  if v_window > 0 and e.created_at < now() - make_interval(mins => v_window) and not public.has_permission('scoring.manage') then raise exception 'UNDO_WINDOW'; end if;
  insert into public.match_events (match_id, tournament_id, team_id, kind, minute, period, revises_id, reason, occurred_at) values (p_match, m.tournament_id, e.team_id, 'revision', e.minute, e.period, e.id, trim(p_reason), now());
  if m.status = 'completed' then update public.matches set status = 'live', winner_team_id = null, result_type = null, completed_at = null where id = p_match; end if;
  perform public.match_project(p_match); perform public.log_score('event_undo', p_match, to_jsonb(e), null, p_reason);
  return public.match_snapshot(p_match);
end $$;

-- type: score (decided by play), walkover, abandoned.
create function public.match_finish(p_match uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_engine text; v_type text := coalesce(p ->> 'type', 'score'); v_winner uuid := nullif(p ->> 'winner_team_id', '')::uuid; v_mom uuid := nullif(p ->> 'mom_player_id', '')::uuid; v_a int; v_b int;
begin
  perform public.require_match_scorer(p_match);
  select * into m from public.matches where id = p_match for update; select s.engine into v_engine from public.tournaments t join public.sports s on s.key = t.sport_key where t.id = m.tournament_id;
  if v_engine = 'cricket' or m.status not in ('live', 'scheduled') or v_type not in ('score', 'walkover', 'abandoned') or m.team_a_id is null or m.team_b_id is null then raise exception 'INVALID_STATUS'; end if;
  if v_type = 'score' then
    if m.status <> 'live' or not (m.phase = 'over' or (v_engine = 'generic' and m.phase = 'break')) then raise exception 'MATCH_NOT_FINISHED'; end if;
    v_a := m.score_a; v_b := m.score_b;
    if v_a = v_b and m.live_state ? 'shootout' then v_a := (m.live_state -> 'shootout' ->> 'a')::int; v_b := (m.live_state -> 'shootout' ->> 'b')::int; end if;
    v_winner := case when v_a > v_b then m.team_a_id when v_b > v_a then m.team_b_id end;
    if v_winner is null and (m.next_match_id is not null or m.stage = 'final') then raise exception 'WINNER_REQUIRED'; end if;
  else
    perform public.bpl_need_reason(p ->> 'reason');
    if v_type = 'walkover' and (v_winner is null or v_winner not in (m.team_a_id, m.team_b_id)) then raise exception 'WINNER_REQUIRED'; end if;
    if v_type = 'abandoned' then v_winner := null; end if;
  end if;
  if v_mom is not null and not exists (select 1 from public.tournament_players where id = v_mom and team_id in (m.team_a_id, m.team_b_id)) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
  update public.matches set status = case when v_type = 'abandoned' then 'abandoned' else 'completed' end, winner_team_id = v_winner, result_type = case when v_type = 'abandoned' then 'no_result' when v_type = 'walkover' then 'walkover' when v_winner is null then 'draw' else 'score' end,
    mom_player_id = v_mom, started_at = coalesce(started_at, now()), completed_at = now(), clock_started_at = null where id = p_match;
  perform public.log_score('result_declared', p_match, public.match_snapshot(p_match), p, p ->> 'reason');
  return public.match_snapshot(p_match);
end $$;

-- An administrator enters or corrects a result by hand. A score built from events cannot be typed over.
create or replace function public.set_match_result(p_match uuid, p_status text, p_winner uuid, p_type text, p_score_a int default 0, p_score_b int default 0, p_sets jsonb default '[]'::jsonb, p_mom uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_engine text; v_scored boolean;
begin
  perform public.require_permission('scoring.manage');
  select * into m from public.matches where id = p_match for update;
  if not found or p_status not in ('live', 'completed', 'abandoned') then raise exception 'INVALID_STATUS'; end if;
  if m.is_locked then raise exception 'MATCH_LOCKED'; end if;
  if p_winner is not null and p_winner not in (m.team_a_id, m.team_b_id) then raise exception 'TEAM_MISMATCH'; end if;
  if p_status = 'completed' and p_winner is null and m.next_match_id is not null then raise exception 'WINNER_REQUIRED'; end if;
  select s.engine into v_engine from public.tournaments t join public.sports s on s.key = t.sport_key where t.id = m.tournament_id;
  v_scored := v_engine = 'cricket' or exists (select 1 from public.match_events_active where match_id = p_match and kind in ('goal', 'penalty', 'own_goal', 'point'));
  update public.matches set status = p_status, winner_team_id = case when p_status = 'completed' then p_winner end,
    result_type = case when p_status = 'abandoned' then 'no_result' when p_status = 'completed' then p_type end, result_margin = null,
    score_a = case when v_scored then score_a else p_score_a end, score_b = case when v_scored then score_b else p_score_b end, sets = case when v_scored and v_engine <> 'cricket' then sets else p_sets end,
    mom_player_id = coalesce(p_mom, mom_player_id), started_at = coalesce(started_at, now()), completed_at = case when p_status <> 'live' then now() end, clock_started_at = case when p_status = 'live' then clock_started_at end
  where id = p_match;
  perform public.log_score('result_manual', p_match, to_jsonb(m), jsonb_build_object('status', p_status, 'winner', p_winner, 'type', p_type, 'a', p_score_a, 'b', p_score_b), null);
end $$;

create function public.lock_match(p_match uuid, p_locked boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('tournaments.manage'); perform public.bpl_need_reason(p_reason);
  update public.matches set is_locked = p_locked where id = p_match and is_locked <> p_locked;
  if not found then raise exception 'INVALID_STATUS'; end if;
  perform public.log_score(case when p_locked then 'match_lock' else 'match_unlock' end, p_match, null, null, p_reason);
end $$;

-- ---------- general cricket: assigned scorers, locks and a trace of every removed ball ----------
do $$ declare f record; v text; begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('start_match', 'start_innings', 'undo_ball', 'record_ball', 'set_crease', 'close_innings') loop
    v := pg_get_functiondef(f.oid);
    v := replace(v, 'public.require_permission(''scoring.manage'')', case when f.proname in ('start_match', 'start_innings', 'undo_ball') then 'public.require_match_scorer(p_match)' else 'public.require_match_scorer((select x.match_id from public.innings x where x.id = p_innings))' end);
    if v not like '%require_match_scorer%' then raise exception 'Cannot update %', f.proname; end if;
    execute v;
  end loop;
end $$;
create function public.delivery_removed() returns trigger
language plpgsql security definer set search_path = '' as $$ begin if pg_trigger_depth() = 1 then perform public.log_score('ball_undo', old.match_id, to_jsonb(old), null, null); end if; return null; end $$;
create trigger deliveries_removed after delete on public.deliveries for each row execute function public.delivery_removed();

-- ---------- statistics skip cancelled events ----------
create or replace view public.player_stats with (security_invoker = on) as
select p.id as player_id, p.tournament_id, p.member_id, p.name_bn, p.name_en, p.photo_url, p.team_id, t.name_bn as team_bn, t.name_en as team_en, t.short_name, t.color,
  coalesce(b.innings, 0) as innings, coalesce(b.runs, 0) as runs, coalesce(b.balls, 0) as balls, coalesce(b.hs, 0) as highest, coalesce(b.fours, 0) as fours, coalesce(b.sixes, 0) as sixes,
  case when b.outs > 0 then round(b.runs::numeric / b.outs, 2) end as average, case when b.balls > 0 then round(b.runs * 100.0 / b.balls, 2) end as strike_rate,
  coalesce(w.balls, 0) as balls_bowled, coalesce(w.runs, 0) as runs_conceded, coalesce(w.wickets, 0) as wickets, case when w.balls > 0 then round(w.runs * 6.0 / w.balls, 2) end as economy,
  (select count(*) from public.deliveries d where d.fielder_id = p.id and d.wicket_type = 'caught')::int as catches,
  (select count(*) from public.matches m where m.mom_player_id = p.id)::int as mom_awards,
  (select count(*) from public.match_events_active e where e.player_id = p.id and e.kind in ('goal', 'penalty') and not (e.period = 5))::int as goals,
  (select count(*) from public.match_events_active e where e.player_id = p.id and e.kind = 'yellow')::int as yellows,
  (select count(*) from public.match_events_active e where e.player_id = p.id and e.kind = 'red')::int as reds,
  (select count(*) from public.match_events_active e where e.assist_id = p.id and e.kind = 'goal')::int as assists,
  (select coalesce(sum(e.value), 0) from public.match_events_active e where e.player_id = p.id and e.kind = 'point')::int as points
from public.tournament_players p
left join public.teams t on t.id = p.team_id
left join lateral (select count(*)::int as innings, sum(runs)::int as runs, sum(balls)::int as balls, max(runs) as hs, count(wicket_type)::int as outs, sum(fours)::int as fours, sum(sixes)::int as sixes from public.batting_card c where c.player_id = p.id) b on true
left join lateral (select sum(balls)::int as balls, sum(runs)::int as runs, sum(wickets)::int as wickets from public.bowling_card c where c.player_id = p.id) w on true;

drop view public.match_list;
create view public.match_list with (security_invoker = on) as
select m.*, t.name_bn as tournament_bn, t.name_en as tournament_en, t.sport_key, t.year, s.engine, t.status as tournament_status,
  t.half_minutes, t.game_points, t.point_cap, t.best_of, t.score_by_sets, coalesce(m.overs, t.overs_per_innings) as overs_limit,
  a.name_bn as a_bn, a.name_en as a_en, a.short_name as a_short, a.color as a_color, a.logo_url as a_logo,
  b.name_bn as b_bn, b.name_en as b_en, b.short_name as b_short, b.color as b_color, b.logo_url as b_logo,
  v.name_bn as venue_bn, v.name_en as venue_en, p.name_bn as mom_bn, p.name_en as mom_en,
  (select jsonb_agg(jsonb_build_object('team_id', i.batting_team_id, 'runs', i.runs, 'wickets', i.wickets, 'balls', i.legal_balls, 'target', i.target, 'overs', i.overs_limit, 'closed', i.is_closed) order by i.number) from public.innings i where i.match_id = m.id) as innings
from public.matches m join public.tournaments t on t.id = m.tournament_id join public.sports s on s.key = t.sport_key
left join public.teams a on a.id = m.team_a_id left join public.teams b on b.id = m.team_b_id
left join public.venues v on v.id = m.venue_id left join public.tournament_players p on p.id = m.mom_player_id;
