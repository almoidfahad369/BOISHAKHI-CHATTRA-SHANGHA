-- ============================================================
-- Keep an active BPL season open while its fixtures are being played.
-- ============================================================
-- The first tournament projection could call a tournament completed as soon
-- as its last match was locked. An active season may still have another
-- tournament, registration, or a scheduled match ahead. Keep the established
-- season behavior: archived seasons are completed, live fixtures show live,
-- unfinished fixtures show ongoing, and an active season stays ongoing.
-- Inactive seasons still become completed when all their fixtures are done.

create or replace view public.bpl_tournament_list with (security_invoker = on) as
select
  t.id,
  t.season_id,
  s.name as season_name,
  s.name_en as season_name_en,
  s.year,
  t.name,
  t.name_en,
  t.format,
  t.overs_per_match,
  case
    when s.archived_at is not null then 'completed'
    when exists (select 1 from public.bpl_matches m where m.tournament_id = t.id and m.status = 'live') then 'live'
    when exists (select 1 from public.bpl_matches m where m.tournament_id = t.id and m.status not in ('completed', 'locked')) then 'ongoing'
    when s.is_active then 'ongoing'
    when coalesce((s.settings_json ->> 'registration_open')::boolean, false) then 'registration'
    when exists (select 1 from public.bpl_matches m where m.tournament_id = t.id) then 'completed'
    else 'ongoing'
  end as status,
  (select count(*)::int from public.bpl_matches m where m.tournament_id = t.id) as match_count,
  (select count(*)::int from public.bpl_matches m where m.tournament_id = t.id and m.status in ('completed', 'locked')) as completed_match_count,
  (select min(m.match_datetime)::date from public.bpl_matches m where m.tournament_id = t.id) as start_date,
  (select max(m.match_datetime)::date from public.bpl_matches m where m.tournament_id = t.id) as end_date,
  (select count(*)::int from (
    select m.team_a_id as team_id from public.bpl_matches m where m.tournament_id = t.id
    union select m.team_b_id from public.bpl_matches m where m.tournament_id = t.id
    union select p.team_id from public.bpl_points_table p where p.tournament_id = t.id
  ) participants where participants.team_id is not null) as team_count,
  (select m.venue from public.bpl_matches m where m.tournament_id = t.id and m.venue <> '' order by m.match_datetime limit 1) as venue,
  t.created_at
from public.bpl_tournaments t
join public.bpl_seasons s on s.id = t.season_id;

grant select on public.bpl_tournament_list to anon, authenticated, service_role;
