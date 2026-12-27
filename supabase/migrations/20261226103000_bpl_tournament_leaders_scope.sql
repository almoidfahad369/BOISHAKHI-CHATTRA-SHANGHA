-- ============================================================
-- Keep each inner tournament's leader board scoped to its participants.
-- ============================================================
-- A player belongs to a BPL season, not directly to an inner tournament.
-- The previous projection therefore repeated every season player on every
-- tournament, usually with zero statistics. Include a player when their
-- current team has a fixture or points-table entry for this tournament, or
-- when they have a recorded ball or player-of-the-match award in it. This
-- keeps historical players visible without leaking the whole season squad.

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
), eligible as (
  select t.id as tournament_id, p.id as player_id
  from public.bpl_tournaments t
  join public.bpl_players p on p.season_id = t.season_id
  where exists (
    select 1 from public.bpl_matches m
    where m.tournament_id = t.id and p.team_id in (m.team_a_id, m.team_b_id)
  ) or exists (
    select 1 from public.bpl_points_table pt
    where pt.tournament_id = t.id and pt.team_id = p.team_id
  ) or exists (
    select 1 from public.bpl_matches m
    join public.bpl_balls x on x.match_id = m.id and not x.is_undone
    where m.tournament_id = t.id
      and p.id in (x.batsman_id, x.non_striker_id, x.bowler_id, x.fielder_id, x.dismissed_id)
  ) or exists (
    select 1 from public.bpl_matches m
    where m.tournament_id = t.id and m.status in ('completed', 'locked') and m.mom_player_id = p.id
  )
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
join eligible e on e.tournament_id = t.id
join public.bpl_players p on p.id = e.player_id
left join public.bpl_teams tm on tm.id = p.team_id
left join played on played.tournament_id = t.id and played.player_id = p.id
left join went_in on went_in.tournament_id = t.id and went_in.player_id = p.id
left join bat on bat.tournament_id = t.id and bat.player_id = p.id
left join gone on gone.tournament_id = t.id and gone.player_id = p.id
left join bowl on bowl.tournament_id = t.id and bowl.player_id = p.id
left join field on field.tournament_id = t.id and field.player_id = p.id
left join mom on mom.tournament_id = t.id and mom.player_id = p.id;

grant select on public.bpl_tournament_leaders to anon, authenticated, service_role;
