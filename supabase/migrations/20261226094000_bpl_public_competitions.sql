-- ============================================================
-- One list of tournaments for the whole club: BPL and the other sports.
-- ============================================================
-- The club keeps its BPL seasons in one table and its other tournaments in
-- another, but to a visitor they are the same thing: a competition with teams,
-- matches and a champion. This view brings both into one list, so the
-- tournaments page, the home page and the counters all read the same rows.
--
-- A BPL season takes its status from what has happened to it and not only from
-- the flags: a season whose matches are all finished is completed even if
-- nobody archived it yet, and a season that has been announced shows up as
-- open for registration. A season with nothing in it yet stays a draft and
-- stays out of sight.

drop view public.competitions;

create view public.competitions with (security_invoker = on) as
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
     where a.season_id = s.id and a.award = 'champion') as champion_bn,
  (select t.name_en from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'champion') as champion_en,
  (select t.name from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'runner_up') as runner_bn,
  (select t.name_en from public.bpl_awards a join public.bpl_teams t on t.id = a.team_id
     where a.season_id = s.id and a.award = 'runner_up') as runner_en,
  (select p.name_bn from public.bpl_awards a join public.bpl_players p on p.id = a.player_id
     where a.season_id = s.id and a.award like 'best%') as best_bn,
  (select p.name_en from public.bpl_awards a join public.bpl_players p on p.id = a.player_id
     where a.season_id = s.id and a.award like 'best%') as best_en,
  (select m.venue from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id and m.venue <> '' order by m.match_datetime limit 1) as venue_bn,
  (select m.venue from public.bpl_matches m join public.bpl_tournaments bt on bt.id = m.tournament_id
     where bt.season_id = s.id and m.venue <> '' order by m.match_datetime limit 1) as venue_en
from public.bpl_seasons s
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
  v.name_en
from public.tournaments t
join public.sports sp on sp.key = t.sport_key
left join public.teams c on c.id = t.champion_team_id
left join public.teams r on r.id = t.runner_up_team_id
left join public.tournament_players bp on bp.id = t.best_player_id
left join public.venues v on v.id = t.venue_id;

-- The match list of BPL now carries the name of the season too, so a visitor
-- sees which league a match belongs to and not only which tournament.
drop view public.bpl_scorer_matches; drop view public.bpl_match_list;
create view public.bpl_match_list with (security_invoker = on) as
select m.*, t.season_id, t.name as tournament_name, t.name_en as tournament_name_en, t.format, t.overs_per_match,
  s.name as season_name, s.name_en as season_name_en,
  a.name as a_name, a.name_en as a_name_en, a.short_name as a_short, a.color as a_color, a.logo_url as a_logo,
  b.name as b_name, b.name_en as b_name_en, b.short_name as b_short, b.color as b_color, b.logo_url as b_logo,
  p.name_bn as mom_bn, p.name_en as mom_en,
  (select jsonb_agg(jsonb_build_object('team_id', i.batting_team_id, 'runs', i.total_runs, 'wickets', i.wickets, 'balls', i.legal_balls, 'target', i.target, 'overs', i.overs_limit, 'closed', i.is_closed) order by i.number) from public.bpl_innings i where i.match_id = m.id) as innings
from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id
join public.bpl_seasons s on s.id = t.season_id
left join public.bpl_teams a on a.id = m.team_a_id left join public.bpl_teams b on b.id = m.team_b_id left join public.bpl_players p on p.id = m.mom_player_id;
create view public.bpl_scorer_matches with (security_invoker = on) as
select m.*, s.user_id as scorer_user_id, s.permission_level from public.bpl_scorers s join public.bpl_match_list m on m.id = any (s.match_ids) where s.is_active;

-- The counters of the home page count the whole club, BPL included.
create or replace function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'members', (select count(*) from public.members where verification_status = 'approved' and is_active),
    'tournaments', (select count(*) from public.tournaments where status not in ('draft', 'cancelled'))
      + (select count(*) from public.bpl_seasons s
         where s.is_active or s.archived_at is not null
            or exists (select 1 from public.bpl_tournaments bt where bt.season_id = s.id)),
    'matches', (select count(*) from public.matches where status = 'completed')
      + (select count(*) from public.bpl_matches where status in ('completed', 'locked')),
    'years', extract(year from public.local_today())::int - (select founded_year from public.club_profile where id = 1));
$$;

-- The views were made again, so their permissions are written down once more.
revoke all on public.competitions, public.bpl_match_list, public.bpl_scorer_matches from public, anon, authenticated;
grant select on public.competitions, public.bpl_match_list to anon, authenticated, service_role;
grant select on public.bpl_scorer_matches to authenticated, service_role;
