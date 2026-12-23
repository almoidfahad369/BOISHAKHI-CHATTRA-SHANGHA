-- ============================================================
-- BPL ball-by-ball engine. Season settings decide strike rotation and revised targets.
-- Every call locks the match row first, so two phones can never write at the same time.
-- ============================================================
create function public.bpl_scoring_match(p_match uuid) returns public.bpl_matches
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches;
begin
  if coalesce(public.bpl_match_level(p_match), '') not in ('manage', 'primary') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into m from public.bpl_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_locked then raise exception 'MATCH_LOCKED'; end if;
  if exists (select 1 from public.bpl_seasons where id = public.bpl_season_of(p_match) and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  return m;
end $$;

create function public.bpl_in_team(p_player uuid, p_team uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_player is not null and not exists (select 1 from public.bpl_players where id = p_player and team_id = p_team) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
end $$;

-- What a scoring screen needs after each action.
create function public.bpl_snapshot(p_match uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', m.status, 'is_locked', m.is_locked, 'result_json', m.result_json,
    'innings', (select to_jsonb(i) from public.bpl_innings i where i.match_id = m.id order by i.number desc limit 1),
    'ball', (select to_jsonb(b) from public.bpl_balls b join public.bpl_innings i on i.id = b.innings_id where b.match_id = m.id and not b.is_undone order by i.number desc, b.seq desc limit 1))
  from public.bpl_matches m where m.id = p_match;
$$;

create function public.bpl_start_match(p_match uuid, p_toss_winner uuid, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match);
begin
  if m.status <> 'scheduled' or m.team_a_id is null or m.team_b_id is null then raise exception 'INVALID_STATUS'; end if;
  if p_toss_winner is null or p_toss_winner not in (m.team_a_id, m.team_b_id) or p_decision is null or p_decision not in ('bat', 'bowl') then raise exception 'TOSS_REQUIRED'; end if;
  update public.bpl_matches set status = 'live', toss_info_json = jsonb_build_object('winner_team_id', p_toss_winner, 'decision', p_decision) where id = p_match;
end $$;

create function public.bpl_start_innings(p_match uuid, p_batting uuid, p_striker uuid, p_non_striker uuid, p_bowler uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); t public.bpl_tournaments; s public.bpl_settings; prev public.bpl_innings; v_bowling uuid;
begin
  if m.status <> 'live' then raise exception 'MATCH_NOT_LIVE'; end if;
  if p_batting is null or p_batting not in (m.team_a_id, m.team_b_id) then raise exception 'TEAM_MISMATCH'; end if;
  if p_striker is null or p_non_striker is null then raise exception 'SELECT_BATTER'; end if;
  if p_bowler is null then raise exception 'SELECT_BOWLER'; end if;
  if p_striker = p_non_striker then raise exception 'SAME_BATTER'; end if;
  select * into t from public.bpl_tournaments where id = m.tournament_id;
  select * into s from public.bpl_settings where season_id = t.season_id;
  select * into prev from public.bpl_innings where match_id = p_match order by number desc limit 1;
  if prev.id is not null and (prev.number = 2 or not prev.is_closed or prev.batting_team_id = p_batting) then raise exception 'INVALID_STATUS'; end if;
  v_bowling := case when p_batting = m.team_a_id then m.team_b_id else m.team_a_id end;
  perform public.bpl_in_team(p_striker, p_batting); perform public.bpl_in_team(p_non_striker, p_batting); perform public.bpl_in_team(p_bowler, v_bowling);
  insert into public.bpl_innings (match_id, number, batting_team_id, bowling_team_id, overs_limit, max_wickets, target, striker_id, non_striker_id, bowler_id)
  values (p_match, coalesce(prev.number, 0) + 1, p_batting, v_bowling, coalesce(prev.overs_limit, t.overs_per_match), coalesce(prev.max_wickets, greatest(s.players_per_side - 1, 1)), prev.total_runs + 1, p_striker, p_non_striker, p_bowler);
  return public.bpl_snapshot(p_match);
end $$;

create function public.bpl_recalc_innings(p_innings uuid) returns public.bpl_innings
language sql security definer set search_path = '' as $$
  update public.bpl_innings i set total_runs = d.runs, wickets = d.wickets, legal_balls = d.legal, extras_json = d.extras
  from (select coalesce(sum(runs + extra_runs), 0) as runs, count(wicket_type) as wickets, count(*) filter (where extra_type is null or extra_type in ('bye', 'legbye')) as legal,
      jsonb_build_object('wide', coalesce(sum(extra_runs) filter (where extra_type = 'wide'), 0), 'noball', coalesce(sum(extra_runs) filter (where extra_type = 'noball'), 0),
        'bye', coalesce(sum(extra_runs) filter (where extra_type = 'bye'), 0), 'legbye', coalesce(sum(extra_runs) filter (where extra_type = 'legbye'), 0)) as extras
    from public.bpl_balls where innings_id = p_innings and not is_undone) d
  where i.id = p_innings returning i.*;
$$;

create function public.bpl_finish_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.bpl_innings; b public.bpl_innings; v jsonb;
begin
  select * into a from public.bpl_innings where match_id = p_match and number = 1;
  select * into b from public.bpl_innings where match_id = p_match and number = 2;
  if b.id is null or not b.is_closed then return; end if;
  v := case when b.total_runs >= b.target then jsonb_build_object('type', 'wickets', 'winner_team_id', b.batting_team_id, 'margin', b.max_wickets - b.wickets)
    when b.total_runs = b.target - 1 then jsonb_build_object('type', 'tie')
    else jsonb_build_object('type', 'runs', 'winner_team_id', a.batting_team_id, 'margin', b.target - 1 - b.total_runs) end;
  if b.is_revised then v := v || '{"revised": true}'; end if;
  update public.bpl_matches set status = 'completed', completed_at = now(), result_json = v || coalesce((select jsonb_build_object('mom_player_id', result_json -> 'mom_player_id') from public.bpl_matches where id = p_match and result_json ? 'mom_player_id'), '{}') where id = p_match;
end $$;

-- Payload: client_uuid, runs (off the bat), extra_type, extra_runs (runs taken; the penalty run is added here), wicket_type, dismissed_id, fielder_id, next_batter_id.
create function public.bpl_record_ball(p_match uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; v_auto boolean;
  v_uuid uuid := (p ->> 'client_uuid')::uuid; v_runs int := coalesce((p ->> 'runs')::int, 0); v_extra text := nullif(p ->> 'extra_type', ''); v_taken int := coalesce((p ->> 'extra_runs')::int, 0);
  v_wicket text := nullif(p ->> 'wicket_type', ''); v_out uuid := nullif(p ->> 'dismissed_id', '')::uuid; v_fielder uuid := nullif(p ->> 'fielder_id', '')::uuid; v_next uuid := nullif(p ->> 'next_batter_id', '')::uuid;
  v_s uuid; v_n uuid; v_b uuid; v_tmp uuid; v_legal boolean;
begin
  if v_uuid is null then raise exception 'INVALID_BALL'; end if;
  -- A retry after a dropped connection carries the same id and changes nothing.
  if exists (select 1 from public.bpl_balls where match_id = p_match and client_uuid = v_uuid) then return public.bpl_snapshot(p_match); end if;
  if m.status <> 'live' then raise exception 'MATCH_NOT_LIVE'; end if;
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1 for update;
  if not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if i.striker_id is null or i.non_striker_id is null then raise exception 'SELECT_BATTER'; end if;
  if i.bowler_id is null then raise exception 'SELECT_BOWLER'; end if;
  if v_runs not between 0 and 6 or v_taken not between 0 and 6 then raise exception 'INVALID_BALL'; end if;
  if v_extra in ('wide', 'bye', 'legbye') and v_runs <> 0 then raise exception 'INVALID_BALL'; end if;
  if v_extra in ('bye', 'legbye') and v_taken < 1 then raise exception 'INVALID_BALL'; end if;
  if (v_extra is null or v_extra = 'noball') and v_taken <> 0 then raise exception 'INVALID_BALL'; end if;
  if v_wicket is not null then
    v_out := coalesce(v_out, i.striker_id);
    if v_out not in (i.striker_id, i.non_striker_id) then raise exception 'INVALID_BALL'; end if;
    if v_wicket <> 'run_out' and (v_out <> i.striker_id or v_runs + v_taken > 0) then raise exception 'INVALID_BALL'; end if;
    if (v_extra = 'noball' and v_wicket <> 'run_out') or (v_extra = 'wide' and v_wicket not in ('run_out', 'stumped', 'hit_wicket')) or (v_extra in ('bye', 'legbye') and v_wicket <> 'run_out') then raise exception 'INVALID_BALL'; end if;
    if v_wicket not in ('caught', 'stumped', 'run_out') then v_fielder := null; end if;
    perform public.bpl_in_team(v_fielder, i.bowling_team_id);
    if v_next is not null then
      perform public.bpl_in_team(v_next, i.batting_team_id);
      if v_next in (i.striker_id, i.non_striker_id) or exists (select 1 from public.bpl_balls where innings_id = i.id and dismissed_id = v_next and not is_undone) then raise exception 'BATTER_OUT'; end if;
    end if;
  end if;
  select st.auto_strike_rotation into v_auto from public.bpl_settings st join public.bpl_tournaments t on t.season_id = st.season_id where t.id = m.tournament_id;

  v_legal := v_extra is null or v_extra in ('bye', 'legbye');
  insert into public.bpl_balls (innings_id, match_id, seq, over_no, ball_no, batsman_id, non_striker_id, bowler_id, runs, extra_type, extra_runs, wicket_type, dismissed_id, fielder_id, client_uuid, recorded_by)
  values (i.id, p_match, (select coalesce(max(seq), 0) + 1 from public.bpl_balls where innings_id = i.id), i.legal_balls / 6, i.legal_balls % 6 + 1, i.striker_id, i.non_striker_id, i.bowler_id,
    v_runs, v_extra, v_taken + case when v_legal then 0 else 1 end, v_wicket, case when v_wicket is not null then v_out end, v_fielder, v_uuid, auth.uid());

  v_s := i.striker_id; v_n := i.non_striker_id; v_b := i.bowler_id;
  if v_auto and (v_runs + v_taken) % 2 = 1 then v_tmp := v_s; v_s := v_n; v_n := v_tmp; end if;
  if v_wicket is not null then if v_s = v_out then v_s := v_next; else v_n := v_next; end if; end if;
  i := public.bpl_recalc_innings(i.id);
  if v_legal and i.legal_balls % 6 = 0 then
    v_b := null;
    if v_auto then v_tmp := v_s; v_s := v_n; v_n := v_tmp; end if;
  end if;
  update public.bpl_innings set striker_id = v_s, non_striker_id = v_n, bowler_id = v_b,
    is_closed = (wickets >= max_wickets or legal_balls >= overs_limit * 6 or (target is not null and total_runs >= target)) where id = i.id returning * into i;
  if i.is_closed and i.number = 2 then perform public.bpl_finish_match(p_match); end if;
  return public.bpl_snapshot(p_match);
end $$;

-- Who is at the crease and who is bowling. Also used to change a batter who retires hurt.
create function public.bpl_set_crease(p_match uuid, p_striker uuid, p_non_striker uuid, p_bowler uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; d public.bpl_balls;
begin
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1 for update;
  if m.status <> 'live' or not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if p_striker = p_non_striker then raise exception 'SAME_BATTER'; end if;
  perform public.bpl_in_team(p_striker, i.batting_team_id); perform public.bpl_in_team(p_non_striker, i.batting_team_id); perform public.bpl_in_team(p_bowler, i.bowling_team_id);
  if exists (select 1 from public.bpl_balls where innings_id = i.id and not is_undone and dismissed_id in (p_striker, p_non_striker)) then raise exception 'BATTER_OUT'; end if;
  select * into d from public.bpl_balls where innings_id = i.id and not is_undone order by seq desc limit 1;
  if p_bowler = d.bowler_id and d.over_no < i.legal_balls / 6 then raise exception 'CONSECUTIVE_OVER'; end if;
  update public.bpl_innings set striker_id = p_striker, non_striker_id = p_non_striker, bowler_id = p_bowler where id = i.id;
  return public.bpl_snapshot(p_match);
end $$;

create function public.bpl_end_over(p_match uuid, p_next_bowler uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings;
begin
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1;
  if m.status <> 'live' or not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if i.legal_balls = 0 or i.legal_balls % 6 <> 0 then raise exception 'OVER_NOT_COMPLETE'; end if;
  if p_next_bowler is null then raise exception 'SELECT_BOWLER'; end if;
  return public.bpl_set_crease(p_match, i.striker_id, i.non_striker_id, p_next_bowler);
end $$;

create function public.bpl_undo_ball(p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; d public.bpl_balls; v_season uuid := public.bpl_season_of(p_match);
begin
  perform public.bpl_need_reason(p_reason);
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1 for update;
  if not found or m.status not in ('live', 'completed') then raise exception 'NOTHING_TO_UNDO'; end if;
  select * into d from public.bpl_balls where innings_id = i.id and not is_undone order by seq desc limit 1;
  if not found then
    if i.number = 1 then raise exception 'NOTHING_TO_UNDO'; end if;
    -- The second innings has not begun: step back to the end of the first.
    delete from public.bpl_innings where id = i.id;
    update public.bpl_matches set status = 'live', result_json = null, completed_at = null where id = p_match and status = 'completed';
    perform public.bpl_log('innings_removed', v_season, p_match, null, to_jsonb(i), null, p_reason);
    return public.bpl_snapshot(p_match);
  end if;
  update public.bpl_balls set is_undone = true where id = d.id;
  update public.bpl_innings set striker_id = d.batsman_id, non_striker_id = d.non_striker_id, bowler_id = d.bowler_id, is_closed = false where id = i.id;
  perform public.bpl_recalc_innings(i.id);
  update public.bpl_matches set status = 'live', result_json = null, completed_at = null where id = p_match and status = 'completed';
  perform public.bpl_log('ball_undo', v_season, p_match, d.id, to_jsonb(d), jsonb_build_object('is_undone', true), p_reason);
  return public.bpl_snapshot(p_match);
end $$;

-- Fixes the runs of an earlier ball. The kind of ball (legal or not) and the wicket stay as recorded, so later overs keep their numbering.
create function public.bpl_correct_ball(p_ball uuid, p_runs int, p_extra_type text, p_extra_runs int, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.bpl_balls; n public.bpl_balls; m public.bpl_matches; i public.bpl_innings; v_extra text := nullif(p_extra_type, ''); v_illegal boolean := coalesce(nullif(p_extra_type, ''), '') in ('wide', 'noball');
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  select * into d from public.bpl_balls where id = p_ball and not is_undone;
  if not found then raise exception 'NOT_FOUND'; end if;
  m := public.bpl_scoring_match(d.match_id);
  if v_illegal <> (coalesce(d.extra_type, '') in ('wide', 'noball')) then raise exception 'CORRECTION_CHANGES_OVER'; end if;
  if p_runs not between 0 and 6 or p_extra_runs not between 0 and 6 or (v_extra in ('wide', 'bye', 'legbye') and p_runs <> 0) or (v_extra in ('bye', 'legbye') and p_extra_runs < 1) or ((v_extra is null or v_extra = 'noball') and p_extra_runs <> 0)
    or (d.wicket_type is not null and d.wicket_type <> 'run_out' and p_runs + p_extra_runs > 0) then raise exception 'INVALID_BALL'; end if;
  update public.bpl_balls set runs = p_runs, extra_type = v_extra, extra_runs = p_extra_runs + case when v_illegal then 1 else 0 end where id = p_ball returning * into n;
  i := public.bpl_recalc_innings(d.innings_id);
  if i.number = 1 then
    update public.bpl_innings set target = i.total_runs + 1 where match_id = d.match_id and number = 2 and not is_revised returning * into i;
    if not found then select * into i from public.bpl_innings where match_id = d.match_id and number = 2; end if;
  end if;
  if i.number = 2 then
    if i.is_closed and i.wickets < i.max_wickets and i.legal_balls < i.overs_limit * 6 and i.total_runs < i.target and exists (select 1 from public.bpl_matches where id = d.match_id and result_json ->> 'type' = 'wickets') then raise exception 'CORRECTION_REOPENS'; end if;
    if not i.is_closed and i.total_runs >= i.target then update public.bpl_innings set is_closed = true where id = i.id; end if;
    if m.status = 'live' or not coalesce((m.result_json ->> 'declared')::boolean, false) then perform public.bpl_finish_match(d.match_id); end if;
  end if;
  if m.status = 'completed' then perform public.bpl_recalc_points(m.tournament_id); perform public.bpl_recalc_stats(public.bpl_season_of(m.id)); end if;
  perform public.bpl_log('ball_corrected', public.bpl_season_of(d.match_id), d.match_id, d.id, to_jsonb(d), to_jsonb(n), p_reason);
end $$;

-- Ends an innings early: declared, rain, or too few batters.
create function public.bpl_end_innings(p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings;
begin
  perform public.bpl_need_reason(p_reason);
  update public.bpl_innings set is_closed = true where id = (select id from public.bpl_innings where match_id = p_match order by number desc limit 1) and not is_closed returning * into i;
  if m.status <> 'live' or i.id is null then raise exception 'INNINGS_CLOSED'; end if;
  perform public.bpl_log('innings_ended', public.bpl_season_of(p_match), p_match, null, jsonb_build_object('innings', i.number, 'runs', i.total_runs, 'wickets', i.wickets, 'overs', i.overs), null, p_reason);
  if i.number = 2 then perform public.bpl_finish_match(p_match); end if;
  return public.bpl_snapshot(p_match);
end $$;

-- Rain: the umpires' DLS sheet gives the new target and overs. Allowed only when DLS is on for the season.
create function public.bpl_revise_target(p_match uuid, p_overs int, p_target int, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; n public.bpl_innings;
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  if not (select st.dls_enabled from public.bpl_settings st where st.season_id = public.bpl_season_of(p_match)) then raise exception 'DLS_DISABLED'; end if;
  select * into i from public.bpl_innings where match_id = p_match and number = 2 for update;
  if m.status <> 'live' or i.id is null or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if p_target < 1 or p_overs < 1 or p_overs > (select overs_limit from public.bpl_innings where match_id = p_match and number = 1) or p_overs * 6 < i.legal_balls then raise exception 'INVALID_TARGET'; end if;
  update public.bpl_innings set overs_limit = p_overs, target = p_target, is_revised = true,
    is_closed = (total_runs >= p_target or legal_balls >= p_overs * 6) where id = i.id returning * into n;
  perform public.bpl_log('target_revised', public.bpl_season_of(p_match), p_match, null, jsonb_build_object('target', i.target, 'overs', i.overs_limit), jsonb_build_object('target', p_target, 'overs', p_overs), p_reason);
  if n.is_closed then perform public.bpl_finish_match(p_match); end if;
  return public.bpl_snapshot(p_match);
end $$;
