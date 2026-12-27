-- ============================================================
-- The season projection must contain BPL seasons only.
-- ============================================================
-- 20261226101500 renamed the first unified competitions view to
-- bpl_season_list. That view also contained the regular-sports UNION branch.
-- Keep its column shape for existing consumers, but replace the query with the
-- BPL-season branch only. In particular, never let a football or badminton
-- tournament become a BPL season in /bpl or in season-ID API lookups.

create or replace view public.bpl_season_list with (security_invoker = on) as
select
  'bpl'::text as type,
  s.id,
  s.name as name_bn,
  s.name_en,
  s.year,
  'cricket'::text as sport_key,
  sp.name_bn as sport_bn,
  sp.name_en as sport_en,
  'cricket'::text as engine,
  case
    when s.archived_at is not null then 'completed'
    when s.is_active then 'ongoing'
    when exists (select 1 from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
                 where bt.season_id = s.id and m.status in ('completed', 'locked'))
     and not exists (select 1 from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
                     where bt.season_id = s.id and m.status not in ('completed', 'locked'))
      then 'completed'
    when coalesce((s.settings_json ->> 'registration_open')::boolean, false) then 'registration'
    when exists (select 1 from public.bpl_tournaments bt where bt.season_id = s.id) then 'ongoing'
    else 'draft'
  end as status,
  (select bt.format from public.bpl_tournaments bt where bt.season_id = s.id order by bt.created_at limit 1) as format,
  ((s.settings_json ->> 'registration_deadline')::date + 1)::timestamp at time zone 'Asia/Dhaka' as application_deadline,
  coalesce((s.settings_json ->> 'registration_open')::boolean, false) as applications_open,
  s.banner_url,
  s.rules_bn,
  s.rules_en,
  s.rules_bn as description_bn,
  s.rules_en as description_en,
  (select count(*)::int from public.bpl_teams bt where bt.season_id = s.id and bt.deleted_at is null) as team_count,
  (select count(*)::int from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id) as match_count,
  (select count(*)::int from public.bpl_tournaments bt where bt.season_id = s.id) as tournament_count,
  (select string_agg(bt.name, ', ' order by bt.created_at) from public.bpl_tournaments bt where bt.season_id = s.id) as tournament_names_bn,
  (select string_agg(coalesce(nullif(bt.name_en, ''), bt.name), ', ' order by bt.created_at) from public.bpl_tournaments bt where bt.season_id = s.id) as tournament_names_en,
  (select min(m.match_datetime)::date from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id) as start_date,
  (select max(m.match_datetime)::date from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id) as end_date,
  (select t.name from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'champion' limit 1) as champion_bn,
  (select t.name_en from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'champion' limit 1) as champion_en,
  (select t.name from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'runner_up' limit 1) as runner_bn,
  (select t.name_en from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'runner_up' limit 1) as runner_en,
  (select p.name_bn from public.bpl_awards a join public.bpl_players p on p.id = a.player_id
     where a.season_id = s.id and a.award like 'best%' limit 1) as best_bn,
  (select p.name_en from public.bpl_awards a join public.bpl_players p on p.id = a.player_id
     where a.season_id = s.id and a.award like 'best%' limit 1) as best_en,
  (select m.venue from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id and m.venue <> '' order by m.match_datetime limit 1) as venue_bn,
  (select m.venue from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id and m.venue <> '' order by m.match_datetime limit 1) as venue_en
from public.bpl_seasons s
join public.sports sp on sp.key = 'cricket';

revoke all on public.bpl_season_list from public, anon, authenticated;
grant select on public.bpl_season_list to anon, authenticated, service_role;

-- The view was changed outside the normal migration CLI on the hosted project.
-- Ask PostgREST to refresh its schema cache so season-ID reads see this view.
notify pgrst, 'reload schema';
