-- ============================================================
-- Physical deletion for every BPL admin section.
-- A record that is deleted leaves the table for good: it is not marked withdrawn,
-- not archived and not only hidden. The reason and the removed row go to the audit trail,
-- so both the BPL audit and the club audit show who removed what and why.
-- ============================================================

-- The admin's own deletion takes the record for good, so the "history is never lost" rule steps aside
-- while public.bpl_delete is running. That function writes the audit row with the reason.
create or replace function public.bpl_delete_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.bpl_remove', true) = 'on' then
    if tg_table_name = 'bpl_matches' then
      update public.bpl_scorers set match_ids = array_remove(match_ids, old.id) where old.id = any (match_ids);
    end if;
    return old;
  end if;
  if tg_table_name = 'bpl_tournaments' then
    if exists (select 1 from public.bpl_matches where tournament_id = old.id and (status <> 'scheduled' or is_locked)) then raise exception 'HAS_HISTORY'; end if;
    perform public.bpl_log('tournament_deleted', old.season_id, null, null, to_jsonb(old), null, null);
  elsif tg_table_name = 'bpl_matches' then
    if old.is_locked then raise exception 'MATCH_LOCKED'; end if;
    if old.status <> 'scheduled' then raise exception 'HAS_HISTORY'; end if;
    update public.bpl_scorers set match_ids = array_remove(match_ids, old.id) where old.id = any (match_ids);
    perform public.bpl_log('match_deleted', (select season_id from public.bpl_tournaments where id = old.tournament_id), null, null, to_jsonb(old), null, null);
  end if;
  return old;
end $$;

-- An archived season is read only. The only exception is the season that is being removed itself:
-- it takes its own records with it, so the guard steps aside while the removal is running.
create or replace function public.bpl_guard_season() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); v uuid; k text[] := array['primary_scorer_id', 'winner_team_id', 'mom_player_id'];
begin
  -- Releasing a scorer is not a change of the record. The other two columns are generated later in the same update.
  if tg_op = 'UPDATE' and tg_table_name = 'bpl_matches' and to_jsonb(old) - k = to_jsonb(new) - k then return new; end if;
  -- Only the removal of the whole season may delete from an archived season.
  if tg_op = 'DELETE' and current_setting('app.bpl_remove', true) = 'on' then return coalesce(new, old); end if;
  v := coalesce((r ->> 'season_id')::uuid, (select season_id from public.bpl_tournaments where id = (r ->> 'tournament_id')::uuid));
  if exists (select 1 from public.bpl_seasons where id = v and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  return coalesce(new, old);
end $$;

-- An archived season cannot be touched. The season branch skips this check on purpose.
create or replace function public.bpl_guard_season_delete(p_season uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_season is not null and exists (select 1 from public.bpl_seasons where id = p_season and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
end $$;

-- Removes one player and everything that points at him. The player leaves the table, his application
-- leaves with him, the balls that carry his name go and the innings keep their totals without his name.
create or replace function public.bpl_drop_player(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p record; v_team uuid; v_app uuid;
begin
  select * into p from public.bpl_players where id = p_player for update;
  if not found then return; end if;
  v_team := p.team_id; v_app := p.application_id;
  delete from public.bpl_balls where batsman_id = p_player or non_striker_id = p_player or bowler_id = p_player or fielder_id = p_player or dismissed_id = p_player;
  update public.bpl_innings set striker_id = null, non_striker_id = null, bowler_id = null where striker_id = p_player or non_striker_id = p_player or bowler_id = p_player;
  delete from public.bpl_awards where player_id = p_player;
  delete from public.bpl_players where id = p_player;
  delete from public.bpl_applications where id = v_app;
  -- The budget of the team is worked out again without him.
  if v_team is not null then update public.bpl_teams set purse_budget = purse_budget where id = v_team; end if;
end $$;

-- One door for every BPL record that may be removed. The table is a fixed list, never free text.
-- Every removal needs the bpl.manage permission and a reason, and every removal is written to the audit.
create or replace function public.bpl_delete(p_table text, p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row jsonb; v_season uuid; v_id uuid; v_code text; v_count int;
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  if p_id is null then raise exception 'NOT_FOUND'; end if;

  if p_table = 'player' then
    select to_jsonb(p), p.season_id into v_row, v_season from public.bpl_players p where p.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    perform public.bpl_log('player_deleted', v_season, null, null, v_row, null, p_reason);
    perform public.bpl_drop_player(p_id);
    return jsonb_build_object('table', 'player', 'id', p_id);

  elsif p_table = 'application' then
    select to_jsonb(a), a.season_id into v_row, v_season from public.bpl_applications a where a.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    perform public.bpl_log('application_deleted', v_season, null, null, v_row, null, p_reason);
    -- The player that was made from this application goes with it.
    select id into v_id from public.bpl_players where application_id = p_id;
    if v_id is not null then perform public.bpl_drop_player(v_id); end if;
    delete from public.bpl_applications where id = p_id;
    return jsonb_build_object('table', 'application', 'id', p_id);

  elsif p_table = 'team' then
    select to_jsonb(x), x.season_id into v_row, v_season from public.bpl_teams x where x.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    -- A team that played or won something keeps its record; only a team without a history can go.
    if exists (select 1 from public.bpl_matches where team_a_id = p_id or team_b_id = p_id)
      or exists (select 1 from public.bpl_innings where batting_team_id = p_id or bowling_team_id = p_id)
      or exists (select 1 from public.bpl_awards where team_id = p_id)
      or exists (select 1 from public.bpl_balls b join public.bpl_players p on p.id in (b.batsman_id, b.non_striker_id, b.bowler_id, b.fielder_id, b.dismissed_id) where p.team_id = p_id)
    then raise exception 'TEAM_HAS_MATCHES'; end if;
    perform public.bpl_log('team_deleted', v_season, null, null, v_row, null, p_reason);
    -- The squad is released, then the team itself leaves the table.
    update public.bpl_players set team_id = null where team_id = p_id;
    delete from public.bpl_teams where id = p_id;
    return jsonb_build_object('table', 'team', 'id', p_id);

  elsif p_table = 'tournament' then
    select to_jsonb(x), x.season_id into v_row, v_season from public.bpl_tournaments x where x.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    perform public.bpl_log('tournament_deleted', v_season, null, null, v_row, null, p_reason);
    -- The matches of the tournament, and everything scored in them, go with it.
    perform set_config('app.bpl_remove', 'on', true);
    delete from public.bpl_tournaments where id = p_id;
    perform set_config('app.bpl_remove', '', true);
    return jsonb_build_object('table', 'tournament', 'id', p_id);

  elsif p_table = 'match' then
    select to_jsonb(m), (select t.season_id from public.bpl_tournaments t where t.id = m.tournament_id) into v_row, v_season from public.bpl_matches m where m.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    perform public.bpl_log('match_deleted', v_season, p_id, null, v_row, null, p_reason);
    -- The innings and the balls of the match go with it.
    perform set_config('app.bpl_remove', 'on', true);
    delete from public.bpl_matches where id = p_id;
    perform set_config('app.bpl_remove', '', true);
    return jsonb_build_object('table', 'match', 'id', p_id);

  elsif p_table = 'season' then
    select to_jsonb(s), s.id into v_row, v_season from public.bpl_seasons s where s.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_log('season_deleted', v_season, null, null, v_row, null, p_reason);
    -- The season takes everything of its own with it.
    perform set_config('app.bpl_remove', 'on', true);
    for v_id in select id from public.bpl_players where season_id = p_id loop perform public.bpl_drop_player(v_id); end loop;
    delete from public.bpl_awards where season_id = p_id;
    delete from public.bpl_applications where season_id = p_id;
    -- The tournaments first: their matches point at the teams.
    delete from public.bpl_tournaments where season_id = p_id;
    delete from public.lottery_sessions where bpl_season_id = p_id;
    delete from public.bpl_teams where season_id = p_id;
    delete from public.bpl_categories where season_id = p_id;
    delete from public.bpl_seasons where id = p_id;
    perform set_config('app.bpl_remove', '', true);
    return jsonb_build_object('table', 'season', 'id', p_id);

  elsif p_table = 'scorer' then
    select count(*) into v_count from public.bpl_scorers where user_id = p_id;
    if v_count = 0 then raise exception 'NOT_FOUND'; end if;
    v_row := (select jsonb_agg(to_jsonb(s) order by s.permission_level) from public.bpl_scorers s where s.user_id = p_id);
    perform public.bpl_log('scorer_deleted', null, null, null, v_row, null, p_reason);
    delete from public.bpl_scorers where user_id = p_id;
    delete from public.user_roles where user_id = p_id and role_id = (select id from public.roles where key = 'match_scorer');
    return jsonb_build_object('table', 'scorer', 'id', p_id);

  elsif p_table = 'category' then
    select to_jsonb(c), c.season_id, c.code into v_row, v_season, v_code from public.bpl_categories c where c.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_guard_season_delete(v_season);
    perform public.bpl_log('category_deleted', v_season, null, null, v_row, null, p_reason);
    perform public.lottery_log(null, 'category_deleted', jsonb_build_object('category', v_code, 'season', v_season), p_reason);
    -- The players of this category keep their place in the squad and lose the category.
    delete from public.bpl_categories where id = p_id;
    return jsonb_build_object('table', 'category', 'id', p_id);

  elsif p_table = 'session' then
    select to_jsonb(s), s.bpl_season_id into v_row, v_season from public.lottery_sessions s where s.id = p_id for update;
    if v_row is null then raise exception 'NOT_FOUND'; end if;
    perform public.bpl_log('lottery_session_deleted', v_season, null, null, v_row, null, p_reason);
    -- The draw of the session goes with it; the history of the session stays in the audit.
    delete from public.lottery_sessions where id = p_id;
    return jsonb_build_object('table', 'session', 'id', p_id);
  end if;

  raise exception 'INVALID_INPUT';
end $$;

-- The points of a removed tournament disappear with it; the club audit has to show that.
create trigger bpl_points_delete_audit after delete on public.bpl_points_table for each row execute function public.audit_row();

-- The helpers work only from inside public.bpl_delete, so nobody can reach them on their own.
revoke execute on function public.bpl_drop_player(uuid), public.bpl_guard_season_delete(uuid) from authenticated, anon, public;
grant execute on function public.bpl_delete(text, uuid, text) to service_role, authenticated;
