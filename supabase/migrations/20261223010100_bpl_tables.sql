-- ============================================================
-- BPL (Boishakhi Premier League): roles, tables, integrity rules
-- Every person comes from public.members. "membership_status" is members.verification_status.
-- ============================================================

insert into public.roles (key, name_bn, name_en, description_bn, description_en) values
  ('bpl_admin', 'BPL অ্যাডমিন', 'BPL Admin', 'BPL সিজন, আবেদন, দল, সূচি, ফল ও পরিসংখ্যান', 'BPL seasons, applications, teams, fixtures, results and statistics'),
  ('match_scorer', 'ম্যাচ স্কোরার', 'Match Scorer', 'কেবল দায়িত্বপ্রাপ্ত BPL ম্যাচের লাইভ স্কোরিং', 'Live scoring of assigned BPL matches only');

insert into public.role_permissions (role_id, permission)
select r.id, p.permission from public.roles r
join (values
  ('super_admin', array['bpl.manage', 'bpl.score', 'bpl.settings']),
  ('bpl_admin', array['bpl.manage', 'bpl.score']),
  ('match_scorer', array['bpl.score'])
) as g(role_key, perms) on g.role_key = r.key
cross join lateral unnest(g.perms) as p(permission);

-- A match scorer is often a volunteer: the role must not open the staff-only data (user list, drafts, media upload).
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.users u on u.id = ur.user_id and u.is_active
    where ur.user_id = auth.uid() and r.key not in ('member', 'match_scorer')
  );
$$;

-- ---------- tables ----------
create table public.bpl_seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  name_en text not null default '',
  year int not null check (year between 2000 and 2100),
  is_active boolean not null default false,
  settings_json jsonb not null default '{"registration_open": true, "registration_deadline": null, "squad_max": 15, "team_budget": 100000}',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (archived_at is null or not is_active)
);
create unique index bpl_one_active_season on public.bpl_seasons (is_active) where is_active;

create table public.bpl_settings (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null unique references public.bpl_seasons (id) on delete cascade,
  points_win int not null default 2 check (points_win between 0 and 20),
  points_tie int not null default 1 check (points_tie between 0 and 20),
  points_loss int not null default 0 check (points_loss between 0 and 20),
  nrr_enabled boolean not null default true,
  dls_enabled boolean not null default false,
  auto_strike_rotation boolean not null default true,
  overs_per_match int not null default 20 check (overs_per_match between 1 and 50),
  players_per_side int not null default 11 check (players_per_side between 2 and 11),
  updated_at timestamptz not null default now(),
  check (points_win >= points_tie and points_tie >= points_loss)
);

create table public.bpl_teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 80),
  name_en text not null default '',
  short_name text not null default '' check (length(short_name) <= 5),
  color text not null default '#0B6E2E' check (color ~ '^#[0-9a-fA-F]{6}$'),
  logo_url text,
  captain_player_id uuid,
  purse_budget numeric(12, 2) not null default 0 check (purse_budget >= 0),
  remaining_budget numeric(12, 2) not null default 0 check (remaining_budget >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, season_id)
);
create unique index bpl_teams_name_idx on public.bpl_teams (season_id, lower(trim(name))) where deleted_at is null;

create table public.bpl_applications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  season_id uuid not null references public.bpl_seasons (id) on delete restrict,
  playing_role text not null check (playing_role in ('batsman', 'bowler', 'all_rounder', 'wicket_keeper')),
  batting_style text not null default 'right' check (batting_style in ('right', 'left')),
  bowling_style text not null default 'none' check (bowling_style in ('none', 'right_fast', 'right_medium', 'right_spin', 'left_fast', 'left_medium', 'left_spin')),
  experience text not null default '' check (length(experience) <= 600),
  preferred_team_id uuid,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint bpl_applications_member_season_key unique (member_id, season_id),
  foreign key (preferred_team_id, season_id) references public.bpl_teams (id, season_id) on delete set null (preferred_team_id),
  check (status <> 'rejected' or length(trim(rejection_reason)) >= 5)
);
create index bpl_applications_season_idx on public.bpl_applications (season_id, status, created_at);

create table public.bpl_players (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.bpl_applications (id) on delete restrict,
  member_id uuid not null references public.members (id) on delete restrict,
  season_id uuid not null references public.bpl_seasons (id) on delete restrict,
  team_id uuid,
  availability_status text not null default 'available' check (availability_status in ('available', 'injured', 'unavailable', 'withdrawn')),
  is_captain boolean not null default false,
  is_wicketkeeper boolean not null default false,
  -- Copied from the member and application so that public scorecards never need to read private member files.
  name_bn text not null, name_en text not null default '',
  playing_role text not null,
  jersey_no int check (jersey_no between 0 and 999),
  price numeric(12, 2) not null default 0 check (price >= 0),
  created_at timestamptz not null default now(),
  unique (member_id, season_id), unique (id, season_id),
  foreign key (team_id, season_id) references public.bpl_teams (id, season_id) on delete set null (team_id)
);
create index bpl_players_team_idx on public.bpl_players (team_id);
create unique index bpl_players_jersey_idx on public.bpl_players (team_id, jersey_no) where jersey_no is not null and team_id is not null;
alter table public.bpl_teams add foreign key (captain_player_id) references public.bpl_players (id) on delete set null;

create table public.bpl_tournaments (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 120),
  name_en text not null default '',
  format text not null check (format in ('round_robin', 'knockout', 'group_knockout')),
  overs_per_match int not null default 20 check (overs_per_match between 1 and 50),
  settings_json jsonb not null default '{"slot_minutes": 180}',
  created_at timestamptz not null default now()
);
create index bpl_tournaments_season_idx on public.bpl_tournaments (season_id);

create table public.bpl_scorers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  match_ids uuid[] not null default '{}',
  permission_level text not null default 'primary' check (permission_level in ('primary', 'read_only')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, permission_level)
);
create index bpl_scorers_matches_idx on public.bpl_scorers using gin (match_ids);

create table public.bpl_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.bpl_tournaments (id) on delete cascade,
  match_no int not null default 1,
  stage text not null default 'group' check (stage in ('group', 'round', 'quarter', 'semi', 'final')),
  round int not null default 1,
  bracket_pos int not null default 0,
  group_name text,
  team_a_id uuid references public.bpl_teams (id) on delete restrict,
  team_b_id uuid references public.bpl_teams (id) on delete restrict,
  slot_a text, slot_b text, -- 'A1' = winner of group A, filled when the groups finish
  next_match_id uuid references public.bpl_matches (id) on delete set null,
  next_slot text check (next_slot in ('a', 'b')),
  venue text not null default '',
  umpire_id uuid references public.members (id) on delete set null,
  umpire_name text,
  match_datetime timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'locked')),
  toss_info_json jsonb,
  result_json jsonb,
  winner_team_id uuid generated always as ((result_json ->> 'winner_team_id')::uuid) stored,
  mom_player_id uuid generated always as ((result_json ->> 'mom_player_id')::uuid) stored,
  primary_scorer_id uuid references public.bpl_scorers (id) on delete set null,
  is_locked boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (team_a_id is null or team_a_id is distinct from team_b_id),
  check (status <> 'locked' or is_locked)
);
create index bpl_matches_tournament_idx on public.bpl_matches (tournament_id, match_no);
create index bpl_matches_time_idx on public.bpl_matches (match_datetime);

create table public.bpl_innings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.bpl_matches (id) on delete cascade,
  number int not null check (number in (1, 2)),
  batting_team_id uuid not null references public.bpl_teams (id) on delete restrict,
  bowling_team_id uuid not null references public.bpl_teams (id) on delete restrict,
  total_runs int not null default 0,
  wickets int not null default 0,
  legal_balls int not null default 0,
  overs numeric(4, 1) generated always as (legal_balls / 6 + (legal_balls % 6) / 10.0) stored,
  extras_json jsonb not null default '{"wide": 0, "noball": 0, "bye": 0, "legbye": 0}',
  overs_limit int not null, max_wickets int not null,
  target int, is_revised boolean not null default false,
  striker_id uuid references public.bpl_players (id), non_striker_id uuid references public.bpl_players (id), bowler_id uuid references public.bpl_players (id),
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (match_id, number)
);

create table public.bpl_balls (
  id uuid primary key default gen_random_uuid(),
  innings_id uuid not null references public.bpl_innings (id) on delete cascade,
  match_id uuid not null references public.bpl_matches (id) on delete cascade,
  seq int not null, over_no int not null, ball_no int not null,
  batsman_id uuid not null references public.bpl_players (id), non_striker_id uuid not null references public.bpl_players (id), bowler_id uuid not null references public.bpl_players (id),
  runs int not null default 0 check (runs between 0 and 7),
  extra_type text check (extra_type in ('wide', 'noball', 'bye', 'legbye')),
  extra_runs int not null default 0 check (extra_runs between 0 and 8), -- includes the one-run penalty of a wide or no-ball
  wicket_type text check (wicket_type in ('bowled', 'caught', 'lbw', 'stumped', 'run_out', 'hit_wicket')),
  dismissed_id uuid references public.bpl_players (id),
  fielder_id uuid references public.bpl_players (id),
  is_undone boolean not null default false,
  client_uuid uuid not null,
  recorded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (innings_id, seq), unique (match_id, client_uuid)
);

create table public.bpl_score_audit (
  id bigint generated always as identity primary key,
  season_id uuid references public.bpl_seasons (id) on delete set null,
  match_id uuid references public.bpl_matches (id) on delete set null,
  ball_id uuid references public.bpl_balls (id) on delete set null,
  action text not null,
  old_value jsonb, new_value jsonb,
  changed_by uuid references public.users (id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index bpl_score_audit_time_idx on public.bpl_score_audit (created_at desc);
create index bpl_score_audit_action_idx on public.bpl_score_audit (action, created_at desc);

create table public.bpl_points_table (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete cascade,
  tournament_id uuid not null references public.bpl_tournaments (id) on delete cascade,
  team_id uuid not null references public.bpl_teams (id) on delete cascade,
  group_name text,
  played int not null default 0, won int not null default 0, lost int not null default 0,
  tie int not null default 0, -- ties and matches without a result
  points int not null default 0,
  nrr numeric(7, 3) not null default 0,
  is_manual_override boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (tournament_id, team_id)
);

create table public.bpl_player_stats (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete cascade,
  player_id uuid not null unique references public.bpl_players (id) on delete cascade,
  matches int not null default 0, innings int not null default 0, dismissals int not null default 0, highest int not null default 0,
  runs int not null default 0, balls_faced int not null default 0, fours int not null default 0, sixes int not null default 0,
  wickets int not null default 0, balls_bowled int not null default 0,
  overs_bowled numeric(6, 1) generated always as (balls_bowled / 6 + (balls_bowled % 6) / 10.0) stored,
  runs_conceded int not null default 0, catches int not null default 0, stumpings int not null default 0, mom_awards int not null default 0,
  updated_at timestamptz not null default now()
);
create index bpl_player_stats_season_idx on public.bpl_player_stats (season_id);

create table public.bpl_awards (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete cascade,
  award text not null check (award in ('champion', 'runner_up', 'best_batsman', 'best_bowler', 'best_all_rounder')),
  team_id uuid references public.bpl_teams (id) on delete restrict,
  player_id uuid references public.bpl_players (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (season_id, award),
  check ((award in ('champion', 'runner_up') and team_id is not null and player_id is null) or (award like 'best%' and player_id is not null and team_id is null))
);

-- ---------- one BPL log, next to the club-wide audit_logs ----------
create function public.bpl_log(p_action text, p_season uuid, p_match uuid, p_ball uuid, p_old jsonb, p_new jsonb, p_reason text) returns void
language sql security definer set search_path = '' as $$
  insert into public.bpl_score_audit (action, season_id, match_id, ball_id, old_value, new_value, reason, changed_by)
  values (p_action, p_season, p_match, p_ball, p_old, p_new, nullif(trim(p_reason), ''), (select id from public.users where id = auth.uid()));
$$;

create function public.bpl_season_of(p_match uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.season_id from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id where m.id = p_match;
$$;

create function public.bpl_need_reason(p_reason text) returns void
language plpgsql immutable set search_path = '' as $$
begin if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if; end $$;

-- ---------- archived seasons are read-only ----------
create function public.bpl_guard_season() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); v uuid; k text[] := array['primary_scorer_id', 'winner_team_id', 'mom_player_id'];
begin
  -- Releasing a scorer is not a change of the record. The other two columns are generated later in the same update.
  if tg_op = 'UPDATE' and tg_table_name = 'bpl_matches' and to_jsonb(old) - k = to_jsonb(new) - k then return new; end if;
  v := coalesce((r ->> 'season_id')::uuid, (select season_id from public.bpl_tournaments where id = (r ->> 'tournament_id')::uuid));
  if exists (select 1 from public.bpl_seasons where id = v and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['bpl_settings','bpl_teams','bpl_applications','bpl_players','bpl_tournaments','bpl_matches','bpl_awards','bpl_points_table'] loop
    execute format('create trigger a_guard_season before insert or update or delete on public.%I for each row execute function public.bpl_guard_season()', t);
  end loop;
  foreach t in array array['bpl_seasons','bpl_settings','bpl_teams','bpl_applications','bpl_players','bpl_tournaments','bpl_matches','bpl_scorers','bpl_awards'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;
-- Ball-by-ball inserts would flood the club log; corrections, undos and manual points always reach it.
create trigger bpl_balls_audit after update or delete on public.bpl_balls for each row execute function public.audit_row();
create trigger bpl_innings_change_audit after update on public.bpl_innings for each row
  when ((old.target, old.overs_limit, old.is_closed) is distinct from (new.target, new.overs_limit, new.is_closed)) execute function public.audit_row();
create trigger bpl_innings_audit after delete on public.bpl_innings for each row execute function public.audit_row();
create trigger bpl_points_audit after update on public.bpl_points_table for each row when (old.is_manual_override or new.is_manual_override) execute function public.audit_row();

create function public.bpl_season_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then insert into public.bpl_settings (season_id) values (new.id); return new; end if;
  if old.archived_at is not null and new.archived_at is not null then raise exception 'SEASON_ARCHIVED'; end if;
  return new;
end $$;
create trigger bpl_seasons_defaults after insert on public.bpl_seasons for each row execute function public.bpl_season_rules();
create trigger bpl_seasons_guard before update on public.bpl_seasons for each row execute function public.bpl_season_rules();

-- ---------- members and applications ----------
create function public.bpl_application_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.member_id is distinct from old.member_id then
    if not exists (select 1 from public.members where id = new.member_id and verification_status = 'approved' and is_active) then
      raise exception 'MEMBER_NOT_APPROVED'; end if;
  end if;
  if tg_op = 'UPDATE' and new.playing_role is distinct from old.playing_role then
    update public.bpl_players set playing_role = new.playing_role where application_id = new.id;
  end if;
  return new;
end $$;
create trigger bpl_applications_rules before insert or update on public.bpl_applications for each row execute function public.bpl_application_rules();

create function public.bpl_sync_member_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.bpl_players p set name_bn = new.full_name_bn, name_en = new.full_name_en from public.bpl_seasons s
  where p.member_id = new.id and s.id = p.season_id and s.archived_at is null;
  return null;
end $$;
create trigger members_bpl_name after update of full_name_bn, full_name_en on public.members for each row
  when (old.full_name_bn is distinct from new.full_name_bn or old.full_name_en is distinct from new.full_name_en) execute function public.bpl_sync_member_name();

-- ---------- squads, budget, captain ----------
create function public.bpl_team_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_spent numeric;
begin
  select coalesce(sum(price), 0) into v_spent from public.bpl_players where team_id = new.id;
  new.remaining_budget := new.purse_budget - v_spent;
  if new.remaining_budget < 0 then raise exception 'PURSE_EXCEEDED'; end if;
  if new.captain_player_id is not null and not exists (select 1 from public.bpl_players where id = new.captain_player_id and team_id = new.id) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
  return new;
end $$;
create trigger bpl_teams_rules before insert or update on public.bpl_teams for each row execute function public.bpl_team_rules();

create function public.bpl_team_captain() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.bpl_players set is_captain = (id is not distinct from new.captain_player_id)
  where team_id = new.id and is_captain is distinct from (id is not distinct from new.captain_player_id);
  return null;
end $$;
create trigger bpl_teams_captain after update of captain_player_id on public.bpl_teams for each row execute function public.bpl_team_captain();

create function public.bpl_player_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max int; v_team public.bpl_teams;
begin
  if tg_op = 'INSERT' or new.team_id is distinct from old.team_id then
    if tg_op = 'UPDATE' and exists (select 1 from public.bpl_balls b where old.id in (b.batsman_id, b.non_striker_id, b.bowler_id, b.fielder_id)) then raise exception 'PLAYER_HAS_PLAYED'; end if;
    new.is_captain := false;
    if new.team_id is not null then
      select * into v_team from public.bpl_teams where id = new.team_id for update;
      if v_team.deleted_at is not null then raise exception 'TEAM_MISMATCH'; end if;
      select coalesce((settings_json ->> 'squad_max')::int, 15) into v_max from public.bpl_seasons where id = new.season_id;
      if (select count(*) from public.bpl_players where team_id = new.team_id and id <> new.id) >= v_max then raise exception 'SQUAD_FULL'; end if;
    end if;
  end if;
  if new.team_id is null then new.price := 0; new.jersey_no := null; end if;
  return new;
end $$;
create trigger bpl_players_rules before insert or update on public.bpl_players for each row execute function public.bpl_player_rules();

create function public.bpl_player_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.team_id is distinct from new.team_id then
    update public.bpl_teams set captain_player_id = null where id = old.team_id and captain_player_id = old.id;
  end if;
  -- The team trigger recomputes the remaining budget and refuses to go below zero.
  update public.bpl_teams set purse_budget = purse_budget where id in (new.team_id, case when tg_op = 'UPDATE' then old.team_id end);
  return null;
end $$;
create trigger bpl_players_after after insert or update of team_id, price on public.bpl_players for each row execute function public.bpl_player_after();

-- ---------- fixtures: teams, clashes, state ----------
create function public.bpl_match_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.bpl_tournaments; o record; v_slot int; v_system boolean := coalesce(current_setting('app.bpl', true), '') = 'on';
begin
  select * into t from public.bpl_tournaments where id = new.tournament_id;
  if tg_op = 'UPDATE' and not v_system then
    if old.is_locked and new.is_locked then raise exception 'MATCH_LOCKED'; end if;
    if old.status <> 'scheduled' and (new.team_a_id, new.team_b_id, new.match_datetime, new.venue, new.tournament_id) is distinct from (old.team_a_id, old.team_b_id, old.match_datetime, old.venue, old.tournament_id) then raise exception 'MATCH_STARTED'; end if;
  end if;
  if exists (select 1 from public.bpl_teams x where x.id in (new.team_a_id, new.team_b_id) and x.season_id <> t.season_id) then raise exception 'TEAM_MISMATCH'; end if;
  if not v_system and exists (select 1 from public.bpl_teams x where x.id in (new.team_a_id, new.team_b_id) and x.deleted_at is not null)
    and (tg_op = 'INSERT' or (new.team_a_id, new.team_b_id) is distinct from (old.team_a_id, old.team_b_id)) then raise exception 'TEAM_MISMATCH'; end if;
  new.venue := trim(new.venue);
  if tg_op = 'INSERT' or new.umpire_id is distinct from old.umpire_id then
    new.umpire_name := (select full_name_bn from public.members where id = new.umpire_id);
  end if;
  if v_system or new.match_datetime is null or new.status <> 'scheduled' then return new; end if;
  if tg_op = 'UPDATE' and (new.team_a_id, new.team_b_id, new.match_datetime, new.venue, new.umpire_id) is not distinct from (old.team_a_id, old.team_b_id, old.match_datetime, old.venue, old.umpire_id) then return new; end if;

  v_slot := coalesce((t.settings_json ->> 'slot_minutes')::int, 180);
  perform pg_advisory_xact_lock(hashtext('bpl_schedule'));
  for o in select m.* from public.bpl_matches m
    where m.id <> new.id and m.status in ('scheduled', 'live') and abs(extract(epoch from m.match_datetime - new.match_datetime)) < v_slot * 60
  loop
    if new.venue <> '' and lower(o.venue) = lower(new.venue) then raise exception 'VENUE_CONFLICT' using detail = o.match_no; end if;
    if new.team_a_id in (o.team_a_id, o.team_b_id) or new.team_b_id in (o.team_a_id, o.team_b_id) then raise exception 'TEAM_CONFLICT' using detail = o.match_no; end if;
    if new.umpire_id = o.umpire_id then raise exception 'UMPIRE_CONFLICT' using detail = o.match_no; end if;
  end loop;
  return new;
end $$;
create trigger bpl_matches_rules before insert or update on public.bpl_matches for each row execute function public.bpl_match_rules();

-- Deletions: history is never lost, and every deletion is written to the BPL log.
create function public.bpl_delete_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'bpl_tournaments' then
    if exists (select 1 from public.bpl_matches where tournament_id = old.id and (status <> 'scheduled' or is_locked)) then raise exception 'HAS_HISTORY'; end if;
    perform public.bpl_log('tournament_deleted', old.season_id, null, null, to_jsonb(old), null, null);
  elsif tg_table_name = 'bpl_matches' then
    if old.is_locked then raise exception 'MATCH_LOCKED'; end if;
    if old.status <> 'scheduled' then raise exception 'HAS_HISTORY'; end if;
    update public.bpl_scorers set match_ids = array_remove(match_ids, old.id) where old.id = any (match_ids);
    perform public.bpl_log('match_deleted', (select season_id from public.bpl_tournaments where id = old.tournament_id), null, null, to_jsonb(old), null, null);
  end if;
  return old;
end $$;
create trigger b_delete_rules before delete on public.bpl_tournaments for each row execute function public.bpl_delete_rules();
create trigger b_delete_rules before delete on public.bpl_matches for each row execute function public.bpl_delete_rules();

-- Granting or removing the scorer role, from this module or from the admin list, keeps the scorer register in step.
create function public.bpl_role_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role text := (select key from public.roles where id = coalesce(new.role_id, old.role_id)); v_user uuid := coalesce(new.user_id, old.user_id); v_info jsonb;
begin
  if v_role is null or v_role not in ('bpl_admin', 'match_scorer') then return null; end if;
  v_info := jsonb_build_object('user', (select full_name from public.users where id = v_user), 'role', v_role);
  if v_role = 'match_scorer' and tg_op = 'INSERT' then
    insert into public.bpl_scorers (user_id, permission_level) values (v_user, 'primary'), (v_user, 'read_only') on conflict (user_id, permission_level) do update set is_active = true;
  elsif v_role = 'match_scorer' and tg_op = 'DELETE' then
    perform set_config('app.bpl', 'on', true);
    update public.bpl_matches set primary_scorer_id = null where primary_scorer_id in (select id from public.bpl_scorers where user_id = v_user);
    perform set_config('app.bpl', '', true);
    update public.bpl_scorers set is_active = false, match_ids = '{}' where user_id = v_user;
  end if;
  perform public.bpl_log('role_change', null, null, null, case when tg_op = 'DELETE' then v_info end, case when tg_op = 'INSERT' then v_info end, null);
  return null;
end $$;
create trigger user_roles_bpl after insert or delete on public.user_roles for each row execute function public.bpl_role_changed();
