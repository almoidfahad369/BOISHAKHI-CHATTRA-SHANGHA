-- ============================================================
-- Balanced category lottery, part 3: the deliveries column name in the two functions
-- that undo a draw. Same text as the live database, so both stay in step.
-- ============================================================
create or replace function public.lottery_reset(p_session uuid, p_reason text, p_phrase text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; a public.lottery_assignments; n int := 0;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  if p_phrase is distinct from 'RESET' then raise exception 'CONFIRM_PHRASE'; end if;
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status = 'reset' then raise exception 'INVALID_STATUS'; end if;
  if s.status = 'confirmed' then
    if exists (select 1 from public.lottery_assignments x join public.deliveries d on x.player_id in (d.striker_id, d.non_striker_id, d.bowler_id, d.fielder_id) where x.session_id = p_session)
      or exists (select 1 from public.lottery_assignments x join public.match_events e on x.player_id in (e.player_id, e.assist_id) where x.session_id = p_session)
      or exists (select 1 from public.lottery_assignments x join public.bpl_balls b on x.bpl_player_id in (b.batsman_id, b.non_striker_id, b.bowler_id, b.dismissed_id, b.fielder_id) where x.session_id = p_session) then raise exception 'PLAYER_HAS_PLAYED'; end if;
    perform set_config('app.assign_via', 'manual', true);
    for a in select * from public.lottery_assignments where session_id = p_session loop
      if a.bpl_player_id is not null then update public.bpl_players set team_id = null where id = a.bpl_player_id and team_id = a.bpl_team_id;
      else update public.tournament_players set team_id = null, status = 'available' where id = a.player_id and team_id = a.team_id; end if;
      n := n + 1;
    end loop;
    perform set_config('app.assign_via', '', true);
  end if;
  update public.lottery_assignments set is_active = false where session_id = p_session;
  update public.lottery_sessions set status = 'reset', public_visible = false, last_reveal = null, last_reveal_key = null where id = p_session;
  perform public.lottery_log(p_session, 'reset', jsonb_build_object('was', s.status, 'released', n), p_reason);
end $$;

create or replace function public.lottery_remove(p_assignment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.lottery_assignments; s public.lottery_sessions;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  select * into a from public.lottery_assignments where id = p_assignment for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from public.lottery_sessions where id = a.session_id for update;
  if s.status not in ('running', 'paused', 'preview', 'confirmed') then raise exception 'INVALID_STATUS'; end if;
  if a.bpl_player_id is not null then
    if exists (select 1 from public.bpl_balls b where a.bpl_player_id in (b.batsman_id, b.non_striker_id, b.bowler_id, b.dismissed_id, b.fielder_id) and b.is_undone = false)
       or exists (select 1 from public.match_events e where a.bpl_player_id in (e.player_id, e.assist_id)) then raise exception 'PLAYER_HAS_PLAYED'; end if;
  else
    if exists (select 1 from public.deliveries d where a.player_id in (d.striker_id, d.non_striker_id, d.bowler_id, d.fielder_id))
       or exists (select 1 from public.match_events e where a.player_id in (e.player_id, e.assist_id)) then raise exception 'PLAYER_HAS_PLAYED'; end if;
  end if;
  if s.status = 'confirmed' then
    perform set_config('app.assign_via', 'manual', true);
    if a.bpl_player_id is not null then update public.bpl_players set team_id = null where id = a.bpl_player_id and team_id = a.bpl_team_id;
    else update public.tournament_players set team_id = null, status = 'available' where id = a.player_id and team_id = a.team_id; end if;
    perform set_config('app.assign_via', '', true);
  end if;
  perform public.lottery_log(p_session => a.session_id, p_action => 'removed',
    p_data => jsonb_build_object('draw_no', a.draw_no, 'player', coalesce(a.bpl_player_id, a.player_id), 'team', coalesce(a.bpl_team_id, a.team_id)), p_reason => p_reason);
  delete from public.lottery_assignments where id = a.id;
end $$;
