-- ============================================================
-- Row level security, grants and realtime for the tables, views and functions of this release
-- ============================================================
do $$ declare t text; begin
  foreach t in array array['team_roles', 'team_change_requests', 'match_scorers', 'score_audit', 'lottery_sessions', 'lottery_assignments', 'lottery_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['public_sponsors', 'public_team_admins', 'competitions', 'bpl_match_list', 'bpl_scorer_matches', 'match_list', 'match_events_active', 'player_stats'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
    if t <> 'bpl_scorer_matches' then execute format('grant select on public.%I to anon', t); end if;
  end loop;
  foreach t in array array['lottery_sessions', 'match_scorers', 'team_change_requests', 'team_roles'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;

-- Lottery tables have no policy on purpose: they are read only through lottery_view, which hides undrawn names.
create policy team_roles_read on public.team_roles for select to authenticated using ((select public.has_permission('bpl.manage')) or (select public.has_permission('tournaments.manage')) or member_id = (select public.my_member_id()));
create policy team_changes_read on public.team_change_requests for select to authenticated
  using (requested_by = (select auth.uid()) or (bpl_team_id is not null and (select public.has_permission('bpl.manage'))) or (team_id is not null and (select public.has_permission('tournaments.manage'))));
create policy match_scorers_read on public.match_scorers for select to authenticated using (user_id = (select auth.uid()) or (select public.has_permission('tournaments.manage')) or (select public.has_permission('scoring.manage')));
create policy score_audit_read on public.score_audit for select to authenticated using ((select public.has_permission('tournaments.manage')) or (select public.has_permission('audit.view')));
grant select on public.team_roles, public.team_change_requests, public.match_scorers, public.score_audit to authenticated;

-- Events and scores change only through the functions below.
revoke insert, update, delete on public.match_events from authenticated;
revoke insert, update on public.matches from authenticated;
grant insert (tournament_id, stage, round, bracket_pos, match_no, team_a_id, team_b_id, next_match_id, next_slot, scheduled_at, venue_id, overs, officials, id), update (stage, match_no, team_a_id, team_b_id, scheduled_at, venue_id, overs, officials) on public.matches to authenticated;

grant insert (rules_bn, rules_en, banner_url), update (rules_bn, rules_en, banner_url) on public.bpl_seasons to authenticated;
grant insert (team_admin_id, max_squad_size), update (team_admin_id, max_squad_size) on public.bpl_teams to authenticated;
grant update (auto_end_innings, undo_window_minutes) on public.bpl_settings to authenticated;

do $$ declare r record; begin
  for r in select p.oid::regprocedure as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('sync_team_roles', 'bpl_squad_size', 'squad_size', 'player_team_rules', 'team_lead_rules', 'team_admin_joins', 'captain_leaves', 'bpl_add_player', 'bpl_remove_player', 'propose_team_change', 'review_team_change',
    'log_score', 'match_events_append_only', 'match_level', 'require_match_scorer', 'assign_match_scorer', 'match_scorer_choices', 'match_project', 'match_snapshot', 'match_record_event', 'match_undo_event', 'match_finish', 'lock_match', 'delivery_removed',
    'lottery_log', 'lottery_number', 'lottery_shuffle', 'lottery_pool', 'lottery_teams', 'lottery_deadline', 'lottery_view', 'lottery_create', 'lottery_start', 'lottery_reveal', 'lottery_confirm', 'lottery_move', 'lottery_reset') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.name);
    execute format('grant execute on function %s to service_role', r.name);
  end loop;
end $$;
grant execute on function public.bpl_add_player(uuid, uuid, text, uuid), public.bpl_remove_player(uuid, text), public.propose_team_change(text, uuid, jsonb, text), public.review_team_change(uuid, boolean, text),
  public.match_level(uuid), public.assign_match_scorer(uuid, uuid, text), public.match_scorer_choices(), public.match_record_event(uuid, jsonb), public.match_undo_event(uuid, text), public.match_finish(uuid, jsonb), public.lock_match(uuid, boolean, text),
  public.lottery_view(uuid, uuid), public.lottery_create(uuid, uuid, text), public.lottery_start(uuid), public.lottery_reveal(uuid, int), public.lottery_confirm(uuid), public.lottery_move(uuid, uuid, text), public.lottery_reset(uuid, text, text) to authenticated;
