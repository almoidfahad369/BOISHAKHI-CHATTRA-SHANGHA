-- ============================================================
-- BPL workflow. Each function checks permission and state itself, and writes the BPL log.
-- ============================================================

-- ---------- seasons ----------
create function public.bpl_activate_season(p_season uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.manage');
  if not exists (select 1 from public.bpl_seasons where id = p_season and archived_at is null) then raise exception 'SEASON_ARCHIVED'; end if;
  update public.bpl_seasons set is_active = false where is_active and id <> p_season;
  update public.bpl_seasons set is_active = true where id = p_season;
  perform public.bpl_log('season_activated', p_season, null, null, null, null, null);
end $$;

create function public.bpl_archive_season(p_season uuid, p_archive boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.manage');
  if p_archive and exists (select 1 from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id where t.season_id = p_season and m.status = 'live') then raise exception 'MATCH_IS_LIVE'; end if;
  update public.bpl_seasons set archived_at = case when p_archive then now() end, is_active = case when p_archive then false else is_active end
  where id = p_season and (archived_at is null) = p_archive;
  if not found then raise exception 'INVALID_STATUS'; end if;
  perform public.bpl_log(case when p_archive then 'season_archived' else 'season_restored' end, p_season, null, null, null, null, null);
end $$;

-- ---------- applications ----------
create function public.bpl_apply(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.bpl_seasons; v_member uuid := public.my_member_id(); m public.members; v_id uuid;
begin
  if v_member is null then raise exception 'MEMBER_NOT_APPROVED'; end if;
  select * into s from public.bpl_seasons where is_active;
  if not found or not coalesce((s.settings_json ->> 'registration_open')::boolean, false)
    or (s.settings_json ->> 'registration_deadline')::date < public.local_today() then raise exception 'REGISTRATION_CLOSED'; end if;
  select * into m from public.members where id = v_member;
  -- Staff open this photo through a signed link, so it may only point to the applicant's own folder.
  if nullif(p ->> 'photo_url', '') is not null and p ->> 'photo_url' not like 'member-docs/' || auth.uid() || '/%' then raise exception 'FILE_INVALID'; end if;
  begin
    insert into public.bpl_applications (member_id, season_id, playing_role, batting_style, bowling_style, experience, preferred_team_id, photo_url)
    values (v_member, s.id, p ->> 'playing_role', p ->> 'batting_style', p ->> 'bowling_style', trim(coalesce(p ->> 'experience', '')),
      (select id from public.bpl_teams where id = nullif(p ->> 'preferred_team_id', '')::uuid and season_id = s.id and deleted_at is null), coalesce(nullif(p ->> 'photo_url', ''), m.photo_url))
    returning id into v_id;
  exception when unique_violation then raise exception 'ALREADY_APPLIED' using errcode = '23505';
  end;
  perform public.notify_user(x.user_id, 'bpl', 'নতুন BPL আবেদন', 'New BPL application', m.full_name_bn || ' ' || s.name || '-এ খেলতে আবেদন করেছেন।', m.full_name_en || ' applied to play in ' || coalesce(nullif(s.name_en, ''), s.name) || '.', '/admin/bpl/applications')
  from (select distinct ur.user_id from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission = 'bpl.manage') x;
  return v_id;
end $$;

-- All or nothing: a bulk decision never stops half way.
create function public.bpl_review_applications(p_ids uuid[], p_approve boolean, p_reason text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare a public.bpl_applications; m public.members; v_season text; n int := 0;
begin
  perform public.require_permission('bpl.manage');
  if not p_approve then perform public.bpl_need_reason(p_reason); end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'NOTHING_SELECTED'; end if;
  for a in select * from public.bpl_applications where id = any (p_ids) order by created_at for update loop
    if a.status = 'approved' or (not p_approve and a.status <> 'pending') then raise exception 'INVALID_STATUS'; end if;
    select * into m from public.members where id = a.member_id;
    select name into v_season from public.bpl_seasons where id = a.season_id;
    if p_approve then
      if m.verification_status <> 'approved' or not m.is_active then raise exception 'MEMBER_NOT_APPROVED'; end if;
      insert into public.bpl_players (application_id, member_id, season_id, is_wicketkeeper, name_bn, name_en, playing_role)
      values (a.id, a.member_id, a.season_id, a.playing_role = 'wicket_keeper', m.full_name_bn, m.full_name_en, a.playing_role);
    end if;
    update public.bpl_applications set status = case when p_approve then 'approved' else 'rejected' end,
      rejection_reason = case when p_approve then null else trim(p_reason) end, reviewed_by = auth.uid(), reviewed_at = now() where id = a.id;
    perform public.bpl_log(case when p_approve then 'application_approved' else 'application_rejected' end, a.season_id, null, null,
      jsonb_build_object('player', m.full_name_bn, 'status', a.status), jsonb_build_object('status', case when p_approve then 'approved' else 'rejected' end), p_reason);
    perform public.notify_user(m.user_id, 'bpl',
      case when p_approve then 'BPL আবেদন অনুমোদিত' else 'BPL আবেদন অনুমোদিত হয়নি' end, case when p_approve then 'BPL application approved' else 'BPL application not approved' end,
      case when p_approve then 'অভিনন্দন! আপনি ' || v_season || '-এর খেলোয়াড় তালিকায় আছেন।' else v_season || ': আপনার আবেদন অনুমোদিত হয়নি। কারণ: ' || trim(p_reason) end,
      case when p_approve then 'Congratulations! You are in the player pool for ' || v_season || '.' else v_season || ': your application was not approved. Reason: ' || trim(p_reason) end, '/portal/bpl', true);
    n := n + 1;
  end loop;
  if n <> (select count(distinct x) from unnest(p_ids) x) then raise exception 'NOT_FOUND'; end if;
  return n;
end $$;

-- BPL Admins see only what a selection needs, never the whole member file or the NID.
create function public.bpl_application_list(p_season uuid, p_status text default null, p_role text default null, p_area uuid default null, p_search text default null, p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.manage');
  return (with hit as (
    select a.*, m.full_name_bn as name_bn, m.full_name_en as name_en, m.membership_id, m.mobile, m.dob, m.verification_status, m.verified_at, m.custom_locality,
      ar.name_bn as area_bn, ar.name_en as area_en, t.name as team_name, t.name_en as team_name_en, u.full_name as reviewer
    from public.bpl_applications a join public.members m on m.id = a.member_id join public.areas ar on ar.id = m.area_id
    left join public.bpl_teams t on t.id = a.preferred_team_id left join public.users u on u.id = a.reviewed_by
    where a.season_id = p_season and (p_status is null or a.status = p_status) and (p_role is null or a.playing_role = p_role) and (p_area is null or m.area_id = p_area)
      and (nullif(trim(p_search), '') is null or concat_ws(' ', m.full_name_bn, m.full_name_en, m.membership_id, m.mobile) ilike '%' || replace(replace(trim(p_search), '%', ''), '_', '') || '%'))
  select jsonb_build_object('total', (select count(*) from hit),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from hit order by (status = 'pending') desc, created_at limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)) x), '[]'::jsonb)));
end $$;

-- ---------- teams ----------
create function public.bpl_remove_team(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.bpl_teams; v_history boolean;
begin
  perform public.require_permission('bpl.manage');
  select * into t from public.bpl_teams where id = p_team and deleted_at is null for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.bpl_matches where status = 'live' and p_team in (team_a_id, team_b_id)) then raise exception 'MATCH_IS_LIVE'; end if;
  v_history := exists (select 1 from public.bpl_matches where p_team in (team_a_id, team_b_id)) or exists (select 1 from public.bpl_awards where team_id = p_team);
  if v_history then update public.bpl_teams set deleted_at = now() where id = p_team;
  else
    update public.bpl_players set team_id = null where team_id = p_team;
    delete from public.bpl_teams where id = p_team;
  end if;
  perform public.bpl_log('team_deleted', t.season_id, null, null, to_jsonb(t), jsonb_build_object('soft', v_history), null);
  return case when v_history then 'archived' else 'deleted' end;
end $$;

-- ---------- points table ----------
create function public.bpl_done(p_status text) returns boolean language sql immutable set search_path = '' as $$ select p_status in ('completed', 'locked') $$;

create view public.bpl_points_list with (security_invoker = on) as
select p.*, t.name, t.name_en, t.short_name, t.color, t.logo_url, tr.name as tournament_name, tr.name_en as tournament_name_en,
  (row_number() over (partition by p.tournament_id, p.group_name order by p.points desc, p.nrr desc, p.won desc, t.name))::int as place
from public.bpl_points_table p join public.bpl_teams t on t.id = p.team_id join public.bpl_tournaments tr on tr.id = p.tournament_id;

-- Group winners move into their knockout slots once every group match is finished, and move out again if one is reopened.
create function public.bpl_fill_knockout(p_tournament uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_done boolean; v_before text := coalesce(current_setting('app.bpl', true), '');
begin
  select bool_and(public.bpl_done(status)) into v_done from public.bpl_matches where tournament_id = p_tournament and stage = 'group';
  if v_done is null then return; end if;
  perform set_config('app.bpl', 'on', true);
  update public.bpl_matches m set team_a_id = x.a, team_b_id = x.b from (
    select k.id,
      case when k.slot_a is null then k.team_a_id when v_done then (select r.team_id from public.bpl_points_list r where r.tournament_id = p_tournament and r.group_name = left(k.slot_a, 1) and r.place = right(k.slot_a, 1)::int) end as a,
      case when k.slot_b is null then k.team_b_id when v_done then (select r.team_id from public.bpl_points_list r where r.tournament_id = p_tournament and r.group_name = left(k.slot_b, 1) and r.place = right(k.slot_b, 1)::int) end as b
    from public.bpl_matches k where k.tournament_id = p_tournament and k.status = 'scheduled' and not k.is_locked and (k.slot_a is not null or k.slot_b is not null)) x
  where m.id = x.id and (m.team_a_id, m.team_b_id) is distinct from (x.a, x.b);
  perform set_config('app.bpl', v_before, true);
end $$;

create function public.bpl_recalc_points(p_tournament uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.bpl_settings;
begin
  select st.* into s from public.bpl_settings st join public.bpl_tournaments t on t.season_id = st.season_id where t.id = p_tournament;
  with side as (
    select m.id, m.group_name, m.status, m.winner_team_id, m.result_json ->> 'type' as type, x.team_id
    from public.bpl_matches m cross join lateral (values (m.team_a_id), (m.team_b_id)) x(team_id)
    where m.tournament_id = p_tournament and m.stage = 'group' and x.team_id is not null
  ), base as (
    select team_id, min(group_name) as group_name, count(*) filter (where public.bpl_done(status)) as played,
      count(*) filter (where public.bpl_done(status) and winner_team_id = team_id) as won,
      count(*) filter (where public.bpl_done(status) and winner_team_id <> team_id) as lost,
      count(*) filter (where public.bpl_done(status) and winner_team_id is null) as tie
    from side group by team_id
  ), rate as (
    -- A side that is all out is charged its full quota. After a revised target the first innings counts as target - 1 from the revised overs.
    select d.team_id,
      sum(case when i.number = 1 and j.is_revised then j.target - 1 else i.total_runs end) filter (where i.batting_team_id = d.team_id) as rf,
      sum(case when i.number = 1 and j.is_revised then j.overs_limit * 6 when i.wickets >= i.max_wickets then i.overs_limit * 6 else i.legal_balls end) filter (where i.batting_team_id = d.team_id) as bf,
      sum(case when i.number = 1 and j.is_revised then j.target - 1 else i.total_runs end) filter (where i.bowling_team_id = d.team_id) as ra,
      sum(case when i.number = 1 and j.is_revised then j.overs_limit * 6 when i.wickets >= i.max_wickets then i.overs_limit * 6 else i.legal_balls end) filter (where i.bowling_team_id = d.team_id) as bb
    from side d join public.bpl_innings i on i.match_id = d.id left join public.bpl_innings j on j.match_id = d.id and j.number = 2
    where public.bpl_done(d.status) and d.type is distinct from 'no_result' and d.type is distinct from 'walkover' group by d.team_id
  )
  insert into public.bpl_points_table as p (season_id, tournament_id, team_id, group_name, played, won, lost, tie, points, nrr)
  select s.season_id, p_tournament, b.team_id, b.group_name, b.played, b.won, b.lost, b.tie, b.won * s.points_win + b.tie * s.points_tie + b.lost * s.points_loss,
    case when s.nrr_enabled then coalesce(round(case when r.bf > 0 then r.rf * 6.0 / r.bf else 0 end - case when r.bb > 0 then r.ra * 6.0 / r.bb else 0 end, 3), 0) else 0 end
  from base b left join rate r on r.team_id = b.team_id
  on conflict (tournament_id, team_id) do update set group_name = excluded.group_name, played = excluded.played, won = excluded.won, lost = excluded.lost, tie = excluded.tie, points = excluded.points, nrr = excluded.nrr, updated_at = now()
  where not p.is_manual_override;
  delete from public.bpl_points_table p where p.tournament_id = p_tournament
    and not exists (select 1 from public.bpl_matches m where m.tournament_id = p_tournament and m.stage = 'group' and p.team_id in (m.team_a_id, m.team_b_id));
  perform public.bpl_fill_knockout(p_tournament);
end $$;

-- ---------- player statistics: finished matches only ----------
create function public.bpl_recalc_stats(p_season uuid) returns void
language sql security definer set search_path = '' as $$
  with done as (
    select m.id, m.mom_player_id from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id where t.season_id = p_season and public.bpl_done(m.status)
  ), b as (select x.* from public.bpl_balls x join done on done.id = x.match_id where not x.is_undone),
  seen as (
    select batsman_id as player_id, match_id from b union select non_striker_id, match_id from b union select bowler_id, match_id from b
    union select fielder_id, match_id from b where fielder_id is not null union select mom_player_id, id from done where mom_player_id is not null
  ), played as (select player_id, count(*) as n from seen group by 1),
  knock as (select batsman_id as player_id, innings_id, sum(runs) as runs, count(*) filter (where extra_type is distinct from 'wide') as balls, count(*) filter (where runs = 4) as fours, count(*) filter (where runs = 6) as sixes from b group by 1, 2),
  went_in as (select player_id, count(distinct innings_id) as n from (select batsman_id as player_id, innings_id from b union select non_striker_id, innings_id from b) z group by 1),
  bat as (select player_id, sum(runs) as runs, sum(balls) as balls, max(runs) as highest, sum(fours) as fours, sum(sixes) as sixes from knock group by 1),
  gone as (select dismissed_id as player_id, count(*) as n from b where wicket_type is not null group by 1),
  bowl as (select bowler_id as player_id, count(*) filter (where extra_type is null or extra_type in ('bye', 'legbye')) as balls, sum(runs + case when extra_type in ('wide', 'noball') then extra_runs else 0 end) as runs,
    count(*) filter (where wicket_type <> 'run_out') as wickets from b group by 1),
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

-- One trigger keeps bracket, points and statistics in step with every result, whoever or whatever changed it.
create function public.bpl_match_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_was boolean := tg_op = 'UPDATE' and public.bpl_done(old.status); v_is boolean := tg_op <> 'DELETE' and public.bpl_done(new.status); v_before text := coalesce(current_setting('app.bpl', true), ''); r public.bpl_matches := coalesce(new, old);
begin
  if tg_op = 'UPDATE' and new.next_match_id is not null and (new.winner_team_id is distinct from old.winner_team_id or v_was <> v_is) then
    if exists (select 1 from public.bpl_matches where id = new.next_match_id and (status <> 'scheduled' or is_locked)) then raise exception 'NEXT_MATCH_STARTED'; end if;
    perform set_config('app.bpl', 'on', true);
    update public.bpl_matches set
      team_a_id = case when new.next_slot = 'a' then case when v_is then new.winner_team_id end else team_a_id end,
      team_b_id = case when new.next_slot = 'b' then case when v_is then new.winner_team_id end else team_b_id end where id = new.next_match_id;
    perform set_config('app.bpl', v_before, true);
  end if;
  if tg_op = 'UPDATE' and v_was = v_is and new.result_json is not distinct from old.result_json and (new.team_a_id, new.team_b_id, new.group_name, new.stage) is not distinct from (old.team_a_id, old.team_b_id, old.group_name, old.stage) then return null; end if;
  if (r.stage = 'group' or (tg_op = 'UPDATE' and old.stage = 'group')) and exists (select 1 from public.bpl_tournaments where id = r.tournament_id) then perform public.bpl_recalc_points(r.tournament_id); end if;
  if v_was or v_is then perform public.bpl_recalc_stats((select season_id from public.bpl_tournaments where id = r.tournament_id)); end if;
  return null;
end $$;
create trigger bpl_matches_after after insert or update or delete on public.bpl_matches for each row execute function public.bpl_match_after();

create function public.bpl_recalculate(p_season uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.manage');
  if exists (select 1 from public.bpl_seasons where id = p_season and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  perform public.bpl_recalc_points(id) from public.bpl_tournaments where season_id = p_season;
  perform public.bpl_recalc_stats(p_season);
end $$;

create function public.bpl_override_points(p_row uuid, p jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.bpl_points_table; n public.bpl_points_table;
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  select * into o from public.bpl_points_table where id = p_row for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.bpl_points_table set played = (p ->> 'played')::int, won = (p ->> 'won')::int, lost = (p ->> 'lost')::int, tie = (p ->> 'tie')::int,
    points = (p ->> 'points')::int, nrr = (p ->> 'nrr')::numeric, is_manual_override = true, updated_at = now() where id = p_row returning * into n;
  perform public.bpl_log('points_override', o.season_id, null, null, to_jsonb(o), to_jsonb(n), p_reason);
  perform public.bpl_fill_knockout(o.tournament_id);
end $$;

create function public.bpl_clear_override(p_row uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.bpl_points_table; n public.bpl_points_table;
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  select * into o from public.bpl_points_table where id = p_row and is_manual_override for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.bpl_points_table set is_manual_override = false where id = p_row;
  perform public.bpl_recalc_points(o.tournament_id);
  select * into n from public.bpl_points_table where id = p_row;
  perform public.bpl_log('points_override_cleared', o.season_id, null, null, to_jsonb(o), to_jsonb(n), p_reason);
end $$;

-- ---------- settings (the update itself is limited to bpl.settings by row level security) ----------
create function public.bpl_settings_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if to_jsonb(old) - 'updated_at' = to_jsonb(new) - 'updated_at' then return null; end if;
  perform public.bpl_log('settings_changed', new.season_id, null, null, to_jsonb(old) - 'updated_at', to_jsonb(new) - 'updated_at', null);
  perform public.bpl_recalc_points(id) from public.bpl_tournaments where season_id = new.season_id;
  return null;
end $$;
create trigger bpl_settings_changed after update on public.bpl_settings for each row execute function public.bpl_settings_changed();
create trigger bpl_settings_touch before update on public.bpl_settings for each row execute function public.touch_updated_at();

-- ---------- fixtures ----------
create function public.bpl_save_fixtures(p_tournament uuid, p_rows jsonb, p_replace boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare v_format text;
begin
  perform public.require_permission('bpl.manage');
  select format into v_format from public.bpl_tournaments where id = p_tournament for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.bpl_matches where tournament_id = p_tournament) then
    if not p_replace then raise exception 'FIXTURES_EXIST'; end if;
    if exists (select 1 from public.bpl_matches where tournament_id = p_tournament and (status <> 'scheduled' or is_locked)) then raise exception 'HAS_HISTORY'; end if;
    delete from public.bpl_matches where tournament_id = p_tournament;
  end if;
  -- Later rounds go first so that every next_match_id already exists.
  insert into public.bpl_matches (id, tournament_id, match_no, stage, round, bracket_pos, group_name, team_a_id, team_b_id, slot_a, slot_b, next_match_id, next_slot, venue, match_datetime)
  select r.id, p_tournament, r.match_no, r.stage, r.round, r.bracket_pos, r.group_name, r.team_a_id, r.team_b_id, r.slot_a, r.slot_b, r.next_match_id, r.next_slot, coalesce(r.venue, ''), r.match_datetime
  from jsonb_to_recordset(p_rows) as r(id uuid, match_no int, stage text, round int, bracket_pos int, group_name text, team_a_id uuid, team_b_id uuid, slot_a text, slot_b text, next_match_id uuid, next_slot text, venue text, match_datetime timestamptz)
  order by r.match_no desc;
  perform public.bpl_log('fixtures_generated', (select season_id from public.bpl_tournaments where id = p_tournament), null, null, null, jsonb_build_object('tournament', p_tournament, 'matches', jsonb_array_length(p_rows), 'format', v_format), null);
  return jsonb_array_length(p_rows);
end $$;

-- ---------- lock, result, awards ----------
create function public.bpl_lock_match(p_match uuid, p_locked boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches; n public.bpl_matches;
begin
  perform public.require_permission('bpl.manage');
  perform public.bpl_need_reason(p_reason);
  select * into m from public.bpl_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_locked = p_locked then raise exception 'INVALID_STATUS'; end if;
  perform set_config('app.bpl', 'on', true);
  update public.bpl_matches set is_locked = p_locked, status = case when p_locked and status = 'completed' then 'locked' when not p_locked and status = 'locked' then 'completed' else status end where id = p_match returning * into n;
  perform set_config('app.bpl', '', true);
  perform public.bpl_log(case when p_locked then 'match_lock' else 'match_unlock' end, public.bpl_season_of(p_match), p_match, null,
    jsonb_build_object('status', m.status, 'is_locked', m.is_locked), jsonb_build_object('status', n.status, 'is_locked', n.is_locked), p_reason);
end $$;

create function public.bpl_declare_result(p_match uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches; v_type text := p ->> 'type'; v_winner uuid := nullif(p ->> 'winner_team_id', '')::uuid; v_mom uuid := nullif(p ->> 'mom_player_id', '')::uuid; v_margin int := nullif(p ->> 'margin', '')::int; v_new jsonb; v_changed boolean;
begin
  perform public.require_permission('bpl.manage');
  select * into m from public.bpl_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_locked then raise exception 'MATCH_LOCKED'; end if;
  if m.team_a_id is null or m.team_b_id is null then raise exception 'INVALID_STATUS'; end if;
  if v_type is null or v_type not in ('runs', 'wickets', 'tie', 'super_over', 'walkover', 'no_result') then raise exception 'INVALID_RESULT'; end if;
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

create function public.bpl_save_awards(p_season uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare k text; v uuid; v_old jsonb; v_team boolean;
begin
  perform public.require_permission('bpl.manage');
  if nullif(p ->> 'champion', '') = nullif(p ->> 'runner_up', '') then raise exception 'TEAM_MISMATCH'; end if;
  select coalesce(jsonb_object_agg(award, coalesce(team_id, player_id)), '{}') into v_old from public.bpl_awards where season_id = p_season;
  foreach k in array array['champion', 'runner_up', 'best_batsman', 'best_bowler', 'best_all_rounder'] loop
    if not p ? k then continue; end if;
    v := nullif(p ->> k, '')::uuid; v_team := k in ('champion', 'runner_up');
    delete from public.bpl_awards where season_id = p_season and award = k and coalesce(team_id, player_id) is distinct from v;
    if v is null then continue; end if;
    if not exists (select 1 from public.bpl_teams where v_team and id = v and season_id = p_season union all select 1 from public.bpl_players where not v_team and id = v and season_id = p_season) then raise exception 'TEAM_MISMATCH'; end if;
    insert into public.bpl_awards (season_id, award, team_id, player_id) values (p_season, k, case when v_team then v end, case when not v_team then v end) on conflict (season_id, award) do nothing;
  end loop;
  perform public.bpl_log('awards_saved', p_season, null, null, v_old, (select coalesce(jsonb_object_agg(award, coalesce(team_id, player_id)), '{}') from public.bpl_awards where season_id = p_season), null);
end $$;

-- ---------- scorers ----------
create function public.bpl_enrol_scorer(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.settings');
  if not exists (select 1 from public.users where id = p_user and is_active) then raise exception 'NOT_FOUND'; end if;
  insert into public.user_roles (user_id, role_id, assigned_by) select p_user, id, auth.uid() from public.roles where key = 'match_scorer' on conflict do nothing;
end $$;

create function public.bpl_revoke_scorer(p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.settings');
  perform public.bpl_need_reason(p_reason);
  perform public.bpl_log('scorer_revoked', null, null, null, (select jsonb_build_object('user', u.full_name, 'matches', (select count(*) from public.bpl_scorers s, unnest(s.match_ids) x where s.user_id = p_user)) from public.users u where u.id = p_user), null, p_reason);
  delete from public.user_roles where user_id = p_user and role_id = (select id from public.roles where key = 'match_scorer');
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- Level 'primary' (one per match), 'read_only', or 'none' to remove the person from the match.
create function public.bpl_assign_scorer(p_match uuid, p_user uuid, p_level text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.bpl_matches; v_row uuid; v_name text;
begin
  perform public.require_permission('bpl.manage');
  if p_level not in ('primary', 'read_only', 'none') then raise exception 'INVALID_STATUS'; end if;
  select * into m from public.bpl_matches where id = p_match for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if m.is_locked then raise exception 'MATCH_LOCKED'; end if;
  if exists (select 1 from public.bpl_seasons where id = public.bpl_season_of(p_match) and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  if p_level <> 'none' then
    select s.id into v_row from public.bpl_scorers s join public.users u on u.id = s.user_id and u.is_active where s.user_id = p_user and s.permission_level = p_level and s.is_active;
    if not found then raise exception 'NOT_A_SCORER'; end if;
  end if;
  select full_name into v_name from public.users where id = p_user;
  update public.bpl_scorers set match_ids = array_remove(match_ids, p_match) where p_match = any (match_ids) and (user_id = p_user or (p_level = 'primary' and permission_level = 'primary'));
  if v_row is not null then update public.bpl_scorers set match_ids = array_append(match_ids, p_match) where id = v_row; end if;
  update public.bpl_matches set primary_scorer_id = (select id from public.bpl_scorers where permission_level = 'primary' and p_match = any (match_ids)) where id = p_match;
  perform public.bpl_log('scorer_assigned', public.bpl_season_of(p_match), p_match, null, null, jsonb_build_object('user', v_name, 'level', p_level), null);
  if p_level <> 'none' then
    perform public.notify_user(p_user, 'bpl', 'BPL স্কোরিংয়ের দায়িত্ব', 'BPL scoring duty', 'ম্যাচ ' || m.match_no || case when p_level = 'primary' then '-এর স্কোরার আপনি।' else ' দেখার অনুমতি পেয়েছেন।' end,
      case when p_level = 'primary' then 'You are the scorer for match ' else 'You can now view match ' end || m.match_no || '.', '/admin/bpl/scoring/' || p_match);
  end if;
end $$;

create function public.bpl_match_level(p_match uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.has_permission('bpl.manage') then 'manage'
    when public.has_permission('bpl.score') then (select s.permission_level from public.bpl_scorers s where s.user_id = auth.uid() and s.is_active and p_match = any (s.match_ids) order by s.permission_level limit 1) end;
$$;

create function public.bpl_overview(p_season uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_permission('bpl.manage');
  return jsonb_build_object(
    'season', (select to_jsonb(s) from public.bpl_seasons s where id = p_season),
    'applications', (select jsonb_build_object('total', count(*), 'pending', count(*) filter (where status = 'pending'), 'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected')) from public.bpl_applications where season_id = p_season),
    'teams', (select count(*) from public.bpl_teams where season_id = p_season and deleted_at is null),
    'players', (select count(*) from public.bpl_players where season_id = p_season and availability_status <> 'withdrawn'),
    'matches', (select jsonb_build_object('scheduled', count(*) filter (where m.status = 'scheduled'), 'live', count(*) filter (where m.status = 'live'), 'completed', count(*) filter (where public.bpl_done(m.status))) from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id where t.season_id = p_season),
    'scorers', (select count(distinct user_id) from public.bpl_scorers where is_active));
end $$;
