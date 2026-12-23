-- ============================================================
-- BPL views, row level security, grants, storage, realtime
-- ============================================================
create view public.bpl_match_list with (security_invoker = on) as
select m.*, t.season_id, t.name as tournament_name, t.name_en as tournament_name_en, t.format, t.overs_per_match,
  a.name as a_name, a.name_en as a_name_en, a.short_name as a_short, a.color as a_color, a.logo_url as a_logo,
  b.name as b_name, b.name_en as b_name_en, b.short_name as b_short, b.color as b_color, b.logo_url as b_logo,
  p.name_bn as mom_bn, p.name_en as mom_en,
  (select jsonb_agg(jsonb_build_object('team_id', i.batting_team_id, 'runs', i.total_runs, 'wickets', i.wickets, 'balls', i.legal_balls, 'target', i.target, 'overs', i.overs_limit) order by i.number) from public.bpl_innings i where i.match_id = m.id) as innings
from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id
left join public.bpl_teams a on a.id = m.team_a_id left join public.bpl_teams b on b.id = m.team_b_id left join public.bpl_players p on p.id = m.mom_player_id;

create view public.bpl_leaders with (security_invoker = on) as
select s.*, p.name_bn, p.name_en, p.playing_role, p.team_id, t.name as team_name, t.name_en as team_name_en, t.short_name, t.color, t.logo_url,
  case when s.balls_faced > 0 then round(s.runs * 100.0 / s.balls_faced, 2) end as strike_rate,
  case when s.dismissals > 0 then round(s.runs::numeric / s.dismissals, 2) end as average,
  case when s.balls_bowled > 0 then round(s.runs_conceded * 6.0 / s.balls_bowled, 2) end as economy
from public.bpl_player_stats s join public.bpl_players p on p.id = s.player_id left join public.bpl_teams t on t.id = p.team_id;

create view public.bpl_scorer_matches with (security_invoker = on) as
select m.*, s.user_id as scorer_user_id, s.permission_level from public.bpl_scorers s join public.bpl_match_list m on m.id = any (s.match_ids) where s.is_active;

-- ---------- row level security ----------
do $$ declare t text; begin
  foreach t in array array['bpl_seasons','bpl_settings','bpl_teams','bpl_applications','bpl_players','bpl_tournaments','bpl_matches','bpl_innings','bpl_balls','bpl_score_audit','bpl_points_table','bpl_player_stats','bpl_scorers','bpl_awards'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  -- Fixtures, scores, tables and statistics are public.
  foreach t in array array['bpl_seasons','bpl_settings','bpl_teams','bpl_players','bpl_tournaments','bpl_matches','bpl_innings','bpl_balls','bpl_points_table','bpl_player_stats','bpl_awards'] loop
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
  end loop;
  foreach t in array array['bpl_seasons','bpl_teams','bpl_tournaments','bpl_matches'] loop
    execute format('create policy %I on public.%I for all to authenticated using ((select public.has_permission(''bpl.manage'')))', t || '_write', t);
  end loop;
end $$;
create policy bpl_settings_write on public.bpl_settings for update to authenticated using ((select public.has_permission('bpl.settings')));
create policy bpl_players_write on public.bpl_players for update to authenticated using ((select public.has_permission('bpl.manage')));
create policy bpl_applications_read on public.bpl_applications for select to authenticated
  using ((select public.has_permission('bpl.manage')) or member_id in (select id from public.members where user_id = (select auth.uid())));
create policy bpl_applications_write on public.bpl_applications for update to authenticated using ((select public.has_permission('bpl.manage')));
create policy bpl_scorers_read on public.bpl_scorers for select to authenticated using (user_id = (select auth.uid()) or (select public.has_permission('bpl.manage')));
create policy bpl_score_audit_read on public.bpl_score_audit for select to authenticated using ((select public.has_permission('bpl.manage')));

-- ---------- grants: start from nothing, because hosted projects grant new objects to the API roles by default ----------
do $$ declare r record; begin
  for r in select c.oid::regclass as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'S') and c.relname like 'bpl\_%' loop
    execute format('revoke all on %s from public, anon, authenticated', r.name);
    execute format('grant all on %s to service_role', r.name);
  end loop;
  for r in select p.oid::regprocedure as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'bpl\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.name);
    execute format('grant execute on function %s to service_role', r.name);
  end loop;
end $$;

grant select on public.bpl_seasons, public.bpl_settings, public.bpl_teams, public.bpl_players, public.bpl_tournaments, public.bpl_matches, public.bpl_innings, public.bpl_balls,
  public.bpl_points_table, public.bpl_player_stats, public.bpl_awards, public.bpl_match_list, public.bpl_leaders, public.bpl_points_list to anon, authenticated;
grant select on public.bpl_applications, public.bpl_scorers, public.bpl_score_audit, public.bpl_scorer_matches to authenticated;

-- Only plain details can be edited directly. Status, results, locks, reviews and scorers change through the functions below.
grant insert (name, name_en, year, settings_json), update (name, name_en, year, settings_json) on public.bpl_seasons to authenticated;
grant insert (season_id, name, name_en, short_name, color, logo_url, purse_budget), update (name, name_en, short_name, color, logo_url, purse_budget, captain_player_id) on public.bpl_teams to authenticated;
grant update (playing_role, batting_style, bowling_style, experience, preferred_team_id) on public.bpl_applications to authenticated;
grant update (team_id, availability_status, is_wicketkeeper, jersey_no, price) on public.bpl_players to authenticated;
grant insert (season_id, name, name_en, format, overs_per_match, settings_json), update (name, name_en, format, overs_per_match, settings_json), delete on public.bpl_tournaments to authenticated;
grant insert (tournament_id, match_no, stage, group_name, team_a_id, team_b_id, venue, umpire_id, match_datetime), update (group_name, team_a_id, team_b_id, venue, umpire_id, match_datetime), delete on public.bpl_matches to authenticated;
grant update (points_win, points_tie, points_loss, nrr_enabled, dls_enabled, auto_strike_rotation, overs_per_match, players_per_side) on public.bpl_settings to authenticated;

grant execute on function public.bpl_done(text) to anon, authenticated;
grant execute on function public.bpl_activate_season(uuid), public.bpl_archive_season(uuid, boolean), public.bpl_apply(jsonb), public.bpl_review_applications(uuid[], boolean, text),
  public.bpl_application_list(uuid, text, text, uuid, text, int, int), public.bpl_remove_team(uuid), public.bpl_recalculate(uuid), public.bpl_override_points(uuid, jsonb, text), public.bpl_clear_override(uuid, text),
  public.bpl_save_fixtures(uuid, jsonb, boolean), public.bpl_lock_match(uuid, boolean, text), public.bpl_declare_result(uuid, jsonb), public.bpl_save_awards(uuid, jsonb),
  public.bpl_enrol_scorer(uuid), public.bpl_revoke_scorer(uuid, text), public.bpl_assign_scorer(uuid, uuid, text), public.bpl_match_level(uuid), public.bpl_overview(uuid),
  public.bpl_start_match(uuid, uuid, text), public.bpl_start_innings(uuid, uuid, uuid, uuid, uuid), public.bpl_record_ball(uuid, jsonb), public.bpl_set_crease(uuid, uuid, uuid, uuid),
  public.bpl_end_over(uuid, uuid), public.bpl_undo_ball(uuid, text), public.bpl_correct_ball(uuid, int, text, int, text), public.bpl_end_innings(uuid, text), public.bpl_revise_target(uuid, int, int, text) to authenticated;

-- ---------- realtime ----------
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['bpl_matches', 'bpl_innings', 'bpl_balls'] loop
      execute format('alter publication supabase_realtime add table public.%I', t);
    end loop;
  end if;
end $$;
