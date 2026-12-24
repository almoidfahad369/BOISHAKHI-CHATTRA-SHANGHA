-- ============================================================
-- BPL ball engine, second version: retired batters and other dismissals, corrections as revision rows,
-- an undo window, optional automatic innings end, and no result before the match is really over.
-- ============================================================
alter table public.bpl_balls drop constraint bpl_balls_extra_type_check, drop constraint bpl_balls_wicket_type_check, drop constraint bpl_balls_innings_id_seq_key,
  add constraint bpl_balls_extra_type_check check (extra_type in ('wide', 'noball', 'bye', 'legbye', 'dead')),
  add constraint bpl_balls_wicket_type_check check (wicket_type in ('bowled', 'caught', 'lbw', 'stumped', 'run_out', 'hit_wicket', 'other', 'retired_out', 'retired_hurt')),
  add column revises_id uuid references public.bpl_balls (id) on delete cascade;
create unique index bpl_balls_seq_idx on public.bpl_balls (innings_id, seq) where not is_undone;

create or replace function public.bpl_recalc_innings(p_innings uuid) returns public.bpl_innings
language sql security definer set search_path = '' as $$
  update public.bpl_innings i set total_runs = d.runs, wickets = d.wickets, legal_balls = d.legal, extras_json = d.extras
  from (select coalesce(sum(runs + extra_runs), 0) as runs, count(*) filter (where wicket_type <> 'retired_hurt') as wickets, count(*) filter (where extra_type is null or extra_type in ('bye', 'legbye')) as legal,
      jsonb_build_object('wide', coalesce(sum(extra_runs) filter (where extra_type = 'wide'), 0), 'noball', coalesce(sum(extra_runs) filter (where extra_type = 'noball'), 0),
        'bye', coalesce(sum(extra_runs) filter (where extra_type = 'bye'), 0), 'legbye', coalesce(sum(extra_runs) filter (where extra_type = 'legbye'), 0)) as extras
    from public.bpl_balls where innings_id = p_innings and not is_undone) d
  where i.id = p_innings returning i.*;
$$;

create or replace function public.bpl_record_ball(p_match uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; v_auto boolean; v_end boolean; v_retired boolean;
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
  select st.auto_strike_rotation, st.auto_end_innings into v_auto, v_end from public.bpl_settings st join public.bpl_tournaments t on t.season_id = st.season_id where t.id = m.tournament_id;
  if not v_end and (i.wickets >= i.max_wickets or i.legal_balls >= i.overs_limit * 6 or i.total_runs >= i.target) then raise exception 'INNINGS_COMPLETE'; end if;
  if i.striker_id is null or i.non_striker_id is null then raise exception 'SELECT_BATTER'; end if;
  if i.bowler_id is null then raise exception 'SELECT_BOWLER'; end if;
  if v_runs not between 0 and 6 or v_taken not between 0 and 6 then raise exception 'INVALID_BALL'; end if;
  if v_extra in ('wide', 'bye', 'legbye') and v_runs <> 0 then raise exception 'INVALID_BALL'; end if;
  if v_extra in ('bye', 'legbye') and v_taken < 1 then raise exception 'INVALID_BALL'; end if;
  if (v_extra is null or v_extra = 'noball') and v_taken <> 0 then raise exception 'INVALID_BALL'; end if;
  -- A batter who retires leaves without a ball being bowled.
  v_retired := coalesce(v_wicket in ('retired_out', 'retired_hurt'), false);
  if v_retired <> coalesce(v_extra = 'dead', false) or (v_extra = 'dead' and v_runs + v_taken > 0) then raise exception 'INVALID_BALL'; end if;
  if v_wicket is not null then
    v_out := coalesce(v_out, i.striker_id);
    if v_out not in (i.striker_id, i.non_striker_id) then raise exception 'INVALID_BALL'; end if;
    if v_wicket not in ('run_out', 'other', 'retired_out', 'retired_hurt') and (v_out <> i.striker_id or v_runs + v_taken > 0) then raise exception 'INVALID_BALL'; end if;
    if (v_extra = 'noball' and v_wicket not in ('run_out', 'other')) or (v_extra = 'wide' and v_wicket not in ('run_out', 'stumped', 'hit_wicket', 'other')) or (v_extra in ('bye', 'legbye') and v_wicket not in ('run_out', 'other')) then raise exception 'INVALID_BALL'; end if;
    if v_wicket not in ('caught', 'stumped', 'run_out') then v_fielder := null; end if;
    perform public.bpl_in_team(v_fielder, i.bowling_team_id);
    if v_next is not null then
      perform public.bpl_in_team(v_next, i.batting_team_id);
      if v_next in (i.striker_id, i.non_striker_id) or exists (select 1 from public.bpl_balls where innings_id = i.id and dismissed_id = v_next and wicket_type <> 'retired_hurt' and not is_undone) then raise exception 'BATTER_OUT'; end if;
    end if;
  end if;

  v_legal := v_extra is null or v_extra in ('bye', 'legbye');
  insert into public.bpl_balls (innings_id, match_id, seq, over_no, ball_no, batsman_id, non_striker_id, bowler_id, runs, extra_type, extra_runs, wicket_type, dismissed_id, fielder_id, client_uuid, recorded_by)
  values (i.id, p_match, (select coalesce(max(seq), 0) + 1 from public.bpl_balls where innings_id = i.id), i.legal_balls / 6, i.legal_balls % 6 + 1, i.striker_id, i.non_striker_id, i.bowler_id,
    v_runs, v_extra, v_taken + case when v_extra in ('wide', 'noball') then 1 else 0 end, v_wicket, case when v_wicket is not null then v_out end, v_fielder, v_uuid, auth.uid());

  v_s := i.striker_id; v_n := i.non_striker_id; v_b := i.bowler_id;
  if v_auto and (v_runs + v_taken) % 2 = 1 then v_tmp := v_s; v_s := v_n; v_n := v_tmp; end if;
  if v_wicket is not null then if v_s = v_out then v_s := v_next; else v_n := v_next; end if; end if;
  i := public.bpl_recalc_innings(i.id);
  if v_legal and i.legal_balls % 6 = 0 then
    v_b := null;
    if v_auto then v_tmp := v_s; v_s := v_n; v_n := v_tmp; end if;
  end if;
  update public.bpl_innings set striker_id = v_s, non_striker_id = v_n, bowler_id = v_b,
    is_closed = v_end and (wickets >= max_wickets or legal_balls >= overs_limit * 6 or (target is not null and total_runs >= target)) where id = i.id returning * into i;
  if i.is_closed and i.number = 2 then perform public.bpl_finish_match(p_match); end if;
  return public.bpl_snapshot(p_match);
end $$;

create or replace function public.bpl_set_crease(p_match uuid, p_striker uuid, p_non_striker uuid, p_bowler uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; d public.bpl_balls;
begin
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1 for update;
  if m.status <> 'live' or not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if p_striker = p_non_striker then raise exception 'SAME_BATTER'; end if;
  perform public.bpl_in_team(p_striker, i.batting_team_id); perform public.bpl_in_team(p_non_striker, i.batting_team_id); perform public.bpl_in_team(p_bowler, i.bowling_team_id);
  if exists (select 1 from public.bpl_balls where innings_id = i.id and not is_undone and wicket_type <> 'retired_hurt' and dismissed_id in (p_striker, p_non_striker)) then raise exception 'BATTER_OUT'; end if;
  select * into d from public.bpl_balls where innings_id = i.id and not is_undone order by seq desc limit 1;
  if p_bowler = d.bowler_id and d.over_no < i.legal_balls / 6 then raise exception 'CONSECUTIVE_OVER'; end if;
  update public.bpl_innings set striker_id = p_striker, non_striker_id = p_non_striker, bowler_id = p_bowler where id = i.id;
  return public.bpl_snapshot(p_match);
end $$;

create or replace function public.bpl_undo_ball(p_match uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches := public.bpl_scoring_match(p_match); i public.bpl_innings; d public.bpl_balls; v_season uuid := public.bpl_season_of(p_match); v_window int;
begin
  perform public.bpl_need_reason(p_reason);
  select * into i from public.bpl_innings where match_id = p_match order by number desc limit 1 for update;
  if not found or m.status not in ('live', 'completed') then raise exception 'NOTHING_TO_UNDO'; end if;
  select * into d from public.bpl_balls where innings_id = i.id and not is_undone order by seq desc limit 1;
  select undo_window_minutes into v_window from public.bpl_settings where season_id = v_season;
  if v_window > 0 and coalesce(d.created_at, i.created_at) < now() - make_interval(mins => v_window) and not public.has_permission('bpl.manage') then raise exception 'UNDO_WINDOW'; end if;
  if d.id is null then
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

create or replace function public.bpl_correct_ball(p_ball uuid, p_runs int, p_extra_type text, p_extra_runs int, p_reason text) returns void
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
    or (d.wicket_type is not null and d.wicket_type not in ('run_out', 'other') and p_runs + p_extra_runs > 0) then raise exception 'INVALID_BALL'; end if;
  if d.extra_type = 'dead' then raise exception 'INVALID_BALL'; end if;
  -- The first record stays as it was; a revision takes its place in the innings.
  update public.bpl_balls set is_undone = true where id = p_ball;
  insert into public.bpl_balls (innings_id, match_id, seq, over_no, ball_no, batsman_id, non_striker_id, bowler_id, runs, extra_type, extra_runs, wicket_type, dismissed_id, fielder_id, client_uuid, recorded_by, revises_id, created_at)
  values (d.innings_id, d.match_id, d.seq, d.over_no, d.ball_no, d.batsman_id, d.non_striker_id, d.bowler_id, p_runs, v_extra, p_extra_runs + case when v_illegal then 1 else 0 end, d.wicket_type, d.dismissed_id, d.fielder_id, gen_random_uuid(), auth.uid(), d.id, d.created_at) returning * into n;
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

create or replace function public.bpl_recalc_stats(p_season uuid) returns void
language sql security definer set search_path = '' as $$
  with done as (
    select m.id, m.mom_player_id from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id where t.season_id = p_season and public.bpl_done(m.status)
  ), b as (select x.* from public.bpl_balls x join done on done.id = x.match_id where not x.is_undone),
  seen as (
    select batsman_id as player_id, match_id from b union select non_striker_id, match_id from b union select bowler_id, match_id from b
    union select fielder_id, match_id from b where fielder_id is not null union select mom_player_id, id from done where mom_player_id is not null
  ), played as (select player_id, count(*) as n from seen group by 1),
  knock as (select batsman_id as player_id, innings_id, sum(runs) as runs, count(*) filter (where extra_type is null or extra_type not in ('wide', 'dead')) as balls, count(*) filter (where runs = 4) as fours, count(*) filter (where runs = 6) as sixes from b group by 1, 2),
  went_in as (select player_id, count(distinct innings_id) as n from (select batsman_id as player_id, innings_id from b union select non_striker_id, innings_id from b) z group by 1),
  bat as (select player_id, sum(runs) as runs, sum(balls) as balls, max(runs) as highest, sum(fours) as fours, sum(sixes) as sixes from knock group by 1),
  gone as (select dismissed_id as player_id, count(*) as n from b where wicket_type <> 'retired_hurt' group by 1),
  bowl as (select bowler_id as player_id, count(*) filter (where extra_type is null or extra_type in ('bye', 'legbye')) as balls, sum(runs + case when extra_type in ('wide', 'noball') then extra_runs else 0 end) as runs,
    count(*) filter (where wicket_type in ('bowled', 'caught', 'lbw', 'stumped', 'hit_wicket')) as wickets from b group by 1),
  field as (select fielder_id as player_id, count(*) filter (where wicket_type = 'caught') as catches, count(*) filter (where wicket_type = 'stumped') as stumpings from b where fielder_id is not null group by 1),
  mom as (select mom_player_id as player_id, count(*) as n from done where mom_player_id is not null group by 1)
  insert into public.bpl_player_stats as s (season_id, player_id, matches, innings, dismissals, highest, runs, balls_faced, fours, sixes, wickets, balls_bowled, runs_conceded, catches, stumpings, mom_awards)
  select p_season, p.id, coalesce(played.n, 0), coalesce(went_in.n, 0), coalesce(gone.n, 0), coalesce(bat.highest, 0), coalesce(bat.runs, 0), coalesce(bat.balls, 0), coalesce(bat.fours, 0), coalesce(bat.sixes, 0),
    coalesce(bowl.wickets, 0), coalesce(bowl.balls, 0), coalesce(bowl.runs, 0), coalesce(field.catches, 0), coalesce(field.stumpings, 0), coalesce(mom.n, 0)
  from public.bpl_players p left join played on played.player_id = p.id left join went_in on went_in.player_id = p.id left join bat on bat.player_id = p.id left join gone on gone.player_id = p.id
  left join bowl on bowl.player_id = p.id left join field on field.player_id = p.id left join mom on mom.player_id = p.id where p.season_id = p_season
  on conflict (player_id) do update set matches = excluded.matches, innings = excluded.innings, dismissals = excluded.dismissals, highest = excluded.highest, runs = excluded.runs, balls_faced = excluded.balls_faced,
    fours = excluded.fours, sixes = excluded.sixes, wickets = excluded.wickets, balls_bowled = excluded.balls_bowled, runs_conceded = excluded.runs_conceded, catches = excluded.catches, stumpings = excluded.stumpings, mom_awards = excluded.mom_awards, updated_at = now();
$$;

create or replace function public.bpl_declare_result(p_match uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches; v_type text := p ->> 'type'; v_winner uuid := nullif(p ->> 'winner_team_id', '')::uuid; v_mom uuid := nullif(p ->> 'mom_player_id', '')::uuid; v_margin int := nullif(p ->> 'margin', '')::int; v_new jsonb; v_changed boolean;
begin
  perform public.require_permission('bpl.manage');
  select * into m from public.bpl_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_locked then raise exception 'MATCH_LOCKED'; end if;
  if m.team_a_id is null or m.team_b_id is null then raise exception 'INVALID_STATUS'; end if;
  if v_type is null or v_type not in ('runs', 'wickets', 'tie', 'super_over', 'walkover', 'no_result') then raise exception 'INVALID_RESULT'; end if;
  -- A match that is being scored ends when its second innings ends. Walkover and no result are always possible.
  if v_type in ('runs', 'wickets', 'tie', 'super_over') and exists (select 1 from public.bpl_innings where match_id = p_match) and not exists (select 1 from public.bpl_innings where match_id = p_match and number = 2 and is_closed) then raise exception 'MATCH_NOT_FINISHED'; end if;
  if v_type in ('tie', 'no_result') then v_winner := null; v_margin := null;
  elsif v_winner is null or v_winner not in (m.team_a_id, m.team_b_id) then raise exception 'WINNER_REQUIRED';
  end if;
  if v_type in ('runs', 'wickets') and (v_margin is null or v_margin < 1 or (v_type = 'wickets' and v_margin > 10)) then raise exception 'MARGIN_REQUIRED'; end if;
  if v_type in ('walkover', 'super_over') then v_margin := null; end if;
  if v_winner is null and (m.next_match_id is not null or m.stage = 'final') then raise exception 'WINNER_REQUIRED'; end if;
  if v_mom is not null and not exists (select 1 from public.bpl_players where id = v_mom and team_id in (m.team_a_id, m.team_b_id)) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
  v_changed := m.result_json is null or m.winner_team_id is distinct from v_winner or m.result_json ->> 'type' is distinct from v_type or (m.result_json ->> 'margin')::int is distinct from v_margin;
  if m.status = 'completed' and v_changed then perform public.bpl_need_reason(p ->> 'reason'); end if;
  v_new := jsonb_strip_nulls(jsonb_build_object('type', v_type, 'winner_team_id', v_winner, 'margin', v_margin, 'mom_player_id', v_mom, 'note', nullif(trim(p ->> 'note'), ''), 'revised', m.result_json -> 'revised',
    'declared', case when v_changed or m.result_json ? 'declared' then true end));
  update public.bpl_innings set is_closed = true where match_id = p_match and not is_closed;
  update public.bpl_matches set status = 'completed', result_json = v_new, completed_at = coalesce(completed_at, now()) where id = p_match;
  perform public.bpl_log('result_declared', public.bpl_season_of(p_match), p_match, null, m.result_json, v_new, p ->> 'reason');
end $$;
