-- ============================================================
-- Public BPL tournaments, at the same granularity as other sports.
-- ============================================================
-- 20261226094000 made a season-level competitions view for the first BPL
-- integration. Keep that projection as bpl_season_list for the dedicated
-- /bpl page, and make competitions a list of individual tournaments instead.
-- Thus every row in bpl_tournaments gets its own public address, even when
-- several tournaments belong to one season or have no fixtures yet.

drop view if exists public.bpl_season_list;
alter view public.competitions rename to bpl_season_list;

drop view if exists public.bpl_tournament_list;
create view public.bpl_tournament_list with (security_invoker = on) as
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
    when exists (select 1 from public.bpl_matches m where m.tournament_id = t.id) then 'completed'
    when coalesce((s.settings_json ->> 'registration_open')::boolean, false) then 'registration'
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

-- Season awards belong to the season, not to an individual inner tournament.
-- The season projection above keeps them; these aliases make that relationship
-- explicit on each public tournament row without inventing new award records.
create or replace view public.bpl_tournament_leaders with (security_invoker = on) as
with done as (
  select m.id, m.tournament_id, m.mom_player_id from public.bpl_matches m
  where m.status in ('completed', 'locked')
), b as (
  select x.*, d.tournament_id from public.bpl_balls x join done d on d.id = x.match_id where not x.is_undone
), seen as (
  select b.tournament_id, b.batsman_id as player_id, b.match_id from b
  union select b.tournament_id, b.non_striker_id, b.match_id from b
  union select b.tournament_id, b.bowler_id, b.match_id from b
  union select b.tournament_id, b.fielder_id, b.match_id from b where b.fielder_id is not null
  union select d.tournament_id, d.mom_player_id, d.id from done d where d.mom_player_id is not null
), played as (
  select tournament_id, player_id, count(*) as n from seen group by 1, 2
), knock as (
  select b.tournament_id, b.batsman_id as player_id, b.innings_id,
    sum(b.runs) as runs, count(*) filter (where b.extra_type is distinct from 'wide') as balls,
    count(*) filter (where b.runs = 4) as fours, count(*) filter (where b.runs = 6) as sixes
  from b group by 1, 2, 3
), went_in as (
  select tournament_id, player_id, count(distinct innings_id) as n from (
    select b.tournament_id, b.batsman_id as player_id, b.innings_id from b
    union select b.tournament_id, b.non_striker_id, b.innings_id from b
  ) z group by 1, 2
), bat as (
  select tournament_id, player_id, sum(runs) as runs, sum(balls) as balls, max(runs) as highest,
    sum(fours) as fours, sum(sixes) as sixes from knock group by 1, 2
), gone as (
  select b.tournament_id, b.dismissed_id as player_id, count(*) as n
  from b where b.wicket_type is not null group by 1, 2
), bowl as (
  select b.tournament_id, b.bowler_id as player_id,
    count(*) filter (where b.extra_type is null or b.extra_type in ('bye', 'legbye')) as balls,
    sum(b.runs + case when b.extra_type in ('wide', 'noball') then b.extra_runs else 0 end) as runs,
    count(*) filter (where b.wicket_type <> 'run_out') as wickets
  from b group by 1, 2
), field as (
  select b.tournament_id, b.fielder_id as player_id,
    count(*) filter (where b.wicket_type = 'caught') as catches,
    count(*) filter (where b.wicket_type = 'stumped') as stumpings
  from b where b.fielder_id is not null group by 1, 2
), mom as (
  select d.tournament_id, d.mom_player_id as player_id, count(*) as n
  from done d where d.mom_player_id is not null group by 1, 2
)
select t.id as tournament_id, t.season_id, p.id as player_id, p.name_bn, p.name_en, p.playing_role, p.team_id,
  tm.name as team_name, tm.name_en as team_name_en, tm.short_name, tm.color, tm.logo_url,
  coalesce(played.n, 0)::int as matches, coalesce(went_in.n, 0)::int as innings,
  coalesce(gone.n, 0)::int as dismissals, coalesce(bat.highest, 0)::int as highest,
  coalesce(bat.runs, 0)::int as runs, coalesce(bat.balls, 0)::int as balls_faced,
  coalesce(bat.fours, 0)::int as fours, coalesce(bat.sixes, 0)::int as sixes,
  coalesce(bowl.wickets, 0)::int as wickets, coalesce(bowl.balls, 0)::int as balls_bowled,
  coalesce(bowl.runs, 0)::int as runs_conceded, coalesce(field.catches, 0)::int as catches,
  coalesce(field.stumpings, 0)::int as stumpings, coalesce(mom.n, 0)::int as mom_awards,
  case when coalesce(bat.balls, 0) > 0 then round(coalesce(bat.runs, 0) * 100.0 / bat.balls, 2) end as strike_rate,
  case when coalesce(gone.n, 0) > 0 then round(coalesce(bat.runs, 0)::numeric / gone.n, 2) end as average,
  case when coalesce(bowl.balls, 0) > 0 then round(coalesce(bowl.runs, 0) * 6.0 / bowl.balls, 2) end as economy
from public.bpl_tournaments t
join public.bpl_players p on p.season_id = t.season_id
left join public.bpl_teams tm on tm.id = p.team_id
left join played on played.tournament_id = t.id and played.player_id = p.id
left join went_in on went_in.tournament_id = t.id and went_in.player_id = p.id
left join bat on bat.tournament_id = t.id and bat.player_id = p.id
left join gone on gone.tournament_id = t.id and gone.player_id = p.id
left join bowl on bowl.tournament_id = t.id and bowl.player_id = p.id
left join field on field.tournament_id = t.id and field.player_id = p.id
left join mom on mom.tournament_id = t.id and mom.player_id = p.id;

-- The unified public list: one BPL row per inner tournament, plus regular
-- tournaments. season_id is the parent season; tournament_id is the stable
-- public identity used by links, APIs and live-match filters.
create view public.competitions with (security_invoker = on) as
select
  'bpl'::text as type,
  l.id,
  l.name as name_bn,
  l.name_en,
  l.year,
  'cricket'::text as sport_key,
  sp.name_bn as sport_bn,
  sp.name_en as sport_en,
  'cricket'::text as engine,
  l.status,
  l.format,
  ((s.settings_json ->> 'registration_deadline')::date + 1)::timestamp at time zone 'Asia/Dhaka' as application_deadline,
  coalesce((s.settings_json ->> 'registration_open')::boolean, false) as applications_open,
  s.banner_url,
  s.rules_bn,
  s.rules_en,
  s.rules_bn as description_bn,
  s.rules_en as description_en,
  l.team_count,
  l.match_count,
  1::int as tournament_count,
  l.name as tournament_names_bn,
  l.name_en as tournament_names_en,
  l.start_date,
  l.end_date,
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
  l.venue as venue_bn,
  l.venue as venue_en,
  s.id as season_id,
  s.name as season_name_bn,
  s.name_en as season_name_en,
  l.id as tournament_id
from public.bpl_tournament_list l
join public.bpl_seasons s on s.id = l.season_id
join public.sports sp on sp.key = 'cricket'
union all
select
  case when sp.engine in ('football', 'badminton') then sp.engine else 'other' end,
  t.id,
  t.name_bn,
  t.name_en,
  t.year,
  t.sport_key,
  sp.name_bn,
  sp.name_en,
  sp.engine,
  t.status,
  t.format,
  t.registration_deadline,
  t.status = 'registration',
  t.banner_url,
  t.rules_bn,
  t.rules_en,
  t.description_bn,
  t.description_en,
  (select count(*)::int from public.teams x where x.tournament_id = t.id),
  (select count(*)::int from public.matches x where x.tournament_id = t.id),
  1,
  null::text,
  null::text,
  t.start_date,
  t.end_date,
  c.name_bn,
  c.name_en,
  r.name_bn,
  r.name_en,
  bp.name_bn,
  bp.name_en,
  v.name_bn,
  v.name_en,
  null::uuid,
  null::text,
  null::text,
  t.id
from public.tournaments t
join public.sports sp on sp.key = t.sport_key
left join public.teams c on c.id = t.champion_team_id
left join public.teams r on r.id = t.runner_up_team_id
left join public.tournament_players bp on bp.id = t.best_player_id
left join public.venues v on v.id = t.venue_id;

-- The homepage counter counts public tournament records, not BPL seasons.
create or replace function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'members', (select count(*) from public.members where verification_status = 'approved' and is_active),
    'tournaments', (select count(*) from public.tournaments where status not in ('draft', 'cancelled'))
      + (select count(*) from public.bpl_tournaments),
    'matches', (select count(*) from public.matches where status = 'completed')
      + (select count(*) from public.bpl_matches where status in ('completed', 'locked')),
    'years', extract(year from public.local_today())::int - (select founded_year from public.club_profile where id = 1));
$$;

-- Recreated and renamed views need their public permissions written down again.
revoke all on public.competitions, public.bpl_season_list, public.bpl_tournament_list, public.bpl_tournament_leaders from public, anon, authenticated;
grant select on public.competitions, public.bpl_season_list, public.bpl_tournament_list, public.bpl_tournament_leaders to anon, authenticated, service_role;
