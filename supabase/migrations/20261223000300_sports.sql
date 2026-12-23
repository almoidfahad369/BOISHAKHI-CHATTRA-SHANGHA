-- ============================================================
-- Sports: tournaments, teams, players, auction, matches, scoring
-- ============================================================

create table public.sports (
  key text primary key,
  name_bn text not null, name_en text not null,
  engine text not null check (engine in ('cricket', 'football', 'badminton', 'generic')),
  is_active boolean not null default true,
  sort_order int not null default 100
);
insert into public.sports (key, name_bn, name_en, engine, sort_order) values
  ('cricket', 'ক্রিকেট', 'Cricket', 'cricket', 1), ('football', 'ফুটবল', 'Football', 'football', 2),
  ('badminton', 'ব্যাডমিন্টন', 'Badminton', 'badminton', 3), ('volleyball', 'ভলিবল', 'Volleyball', 'generic', 4),
  ('kabaddi', 'কাবাডি', 'Kabaddi', 'generic', 5), ('athletics', 'অ্যাথলেটিকস', 'Athletics', 'generic', 6), ('other', 'অন্যান্য', 'Other', 'generic', 99);

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name_bn text not null, name_en text not null default '',
  address text not null default '', map_url text,
  is_active boolean not null default true
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  sport_key text not null references public.sports (key) on delete restrict,
  name_bn text not null, name_en text not null default '',
  year int not null check (year between 1990 and 2200),
  format text not null check (format in ('t20_auction', 'league', 'league_knockout', 'knockout', 'singles', 'doubles', 'event')),
  status text not null default 'draft' check (status in ('draft', 'registration', 'auction', 'ongoing', 'completed', 'cancelled')),
  start_date date, end_date date,
  registration_deadline timestamptz,
  auction_at timestamptz,
  venue_id uuid references public.venues (id) on delete set null,
  description_bn text not null default '', description_en text not null default '',
  overs_per_innings int not null default 20 check (overs_per_innings between 1 and 50),
  players_per_side int not null default 11 check (players_per_side between 1 and 15),
  squad_max int not null default 15 check (squad_max between 1 and 40),
  budget_cap int not null default 0 check (budget_cap >= 0),
  bid_increment int not null default 500 check (bid_increment > 0),
  bid_seconds int not null default 30 check (bid_seconds between 5 and 300),
  points_win int not null default 2, points_tie int not null default 1,
  champion_team_id uuid, runner_up_team_id uuid, best_player_id uuid,
  created_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index tournaments_status_idx on public.tournaments (status, start_date desc);
create index tournaments_year_idx on public.tournaments (year desc);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name_bn text not null, name_en text not null default '',
  short_name text not null default '' check (length(short_name) <= 5),
  logo_url text, color text not null default '#0B6E2E' check (color ~ '^#[0-9a-fA-F]{6}$'),
  owner_name text not null default '',
  owner_user_id uuid references public.users (id) on delete set null,
  purse int not null default 0 check (purse >= 0),
  group_name text not null default '', seed int,
  created_at timestamptz not null default now(),
  unique (tournament_id, name_bn)
);

alter table public.tournaments
  add foreign key (champion_team_id) references public.teams (id) on delete set null,
  add foreign key (runner_up_team_id) references public.teams (id) on delete set null;
alter table public.finance_transactions add foreign key (tournament_id) references public.tournaments (id) on delete restrict;

create table public.tournament_players (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  member_id uuid references public.members (id) on delete set null,
  name_bn text not null default '', name_en text not null default '',
  photo_url text,
  category text not null default 'C' check (category in ('A', 'B', 'C', 'Uncapped')),
  role text not null default 'all_rounder' check (role in ('batsman', 'bowler', 'all_rounder', 'wicket_keeper', 'player', 'goalkeeper')),
  batting_style text not null default '', bowling_style text not null default '',
  base_price int not null default 0 check (base_price >= 0),
  career_note text not null default '',
  jersey_no int,
  status text not null default 'registered' check (status in ('registered', 'available', 'sold', 'unsold', 'withdrawn')),
  sold_price int, team_id uuid references public.teams (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tournament_id, member_id)
);
create index tournament_players_team_idx on public.tournament_players (team_id);
create index tournament_players_status_idx on public.tournament_players (tournament_id, status);
alter table public.tournaments add foreign key (best_player_id) references public.tournament_players (id) on delete set null;

create function public.fill_player_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is not null and new.name_bn = '' then
    select full_name_bn, full_name_en into new.name_bn, new.name_en from public.members where id = new.member_id;
  end if;
  if new.name_bn = '' then raise exception 'NAME_REQUIRED'; end if;
  if new.team_id is not null and not exists (select 1 from public.teams where id = new.team_id and tournament_id = new.tournament_id) then raise exception 'TEAM_MISMATCH'; end if;
  return new;
end $$;
create trigger tournament_players_name before insert or update on public.tournament_players for each row execute function public.fill_player_name();

create function public.team_default_purse() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.purse = 0 then select budget_cap into new.purse from public.tournaments where id = new.tournament_id; end if;
  return new;
end $$;
create trigger teams_purse before insert on public.teams for each row execute function public.team_default_purse();

create function public.join_tournament(p_tournament uuid, p_role text, p_batting text, p_bowling text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; v_member uuid := public.my_member_id();
begin
  if v_member is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into t from public.tournaments where id = p_tournament;
  if not found or t.status <> 'registration' or (t.registration_deadline is not null and t.registration_deadline < now()) then raise exception 'REGISTRATION_CLOSED'; end if;
  if exists (select 1 from public.tournament_players where tournament_id = p_tournament and member_id = v_member) then raise exception 'ALREADY_REGISTERED'; end if;
  insert into public.tournament_players (tournament_id, member_id, role, batting_style, bowling_style, career_note)
  values (p_tournament, v_member, p_role, coalesce(p_batting, ''), coalesce(p_bowling, ''), coalesce(p_note, ''));
end $$;

-- ============================================================
-- Auction
-- ============================================================
create table public.auction_state (
  tournament_id uuid primary key references public.tournaments (id) on delete cascade,
  status text not null default 'idle' check (status in ('idle', 'live', 'paused', 'ended')),
  current_player_id uuid references public.tournament_players (id) on delete set null,
  current_bid int, current_team_id uuid references public.teams (id) on delete set null,
  ends_at timestamptz, seconds_left int,
  last_result jsonb,
  updated_at timestamptz not null default now()
);

create table public.auction_bids (
  id bigint generated always as identity primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.tournament_players (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  amount int not null check (amount >= 0),
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index auction_bids_player_idx on public.auction_bids (player_id, id desc);

create view public.team_summary with (security_invoker = on) as
select t.*, coalesce(s.spent, 0)::int as spent, (t.purse - coalesce(s.spent, 0))::int as remaining, coalesce(s.squad, 0)::int as squad_count
from public.teams t left join lateral (
  select sum(coalesce(p.sold_price, 0)) as spent, count(*) as squad from public.tournament_players p where p.team_id = t.id
) s on true;

create function public.auction_open_player(p_tournament uuid, p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; s public.auction_state;
begin
  perform public.require_permission('auction.manage');
  select * into t from public.tournaments where id = p_tournament;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.auction_state (tournament_id) values (p_tournament) on conflict do nothing;
  select * into s from public.auction_state where tournament_id = p_tournament for update;
  if s.current_player_id is not null then raise exception 'PLAYER_IN_PROGRESS'; end if;
  if not exists (select 1 from public.tournament_players where id = p_player and tournament_id = p_tournament and status in ('available', 'unsold')) then raise exception 'PLAYER_NOT_AVAILABLE'; end if;
  if t.status in ('draft', 'registration') then
    update public.tournaments set status = 'auction' where id = p_tournament;
    perform public.notify_user(m.user_id, 'auction', 'নিলাম শুরু হয়েছে', 'The auction has started', t.name_bn || ' নিলাম এখন লাইভ।', coalesce(nullif(t.name_en, ''), t.name_bn) || ' auction is live now.', '/auction/' || t.id, true, 'auction-live:' || t.id || ':' || m.id)
    from public.tournament_players tp join public.members m on m.id = tp.member_id where tp.tournament_id = p_tournament and tp.status = 'available' and m.user_id is not null;
  end if;
  update public.auction_state set status = 'live', current_player_id = p_player, current_bid = null, current_team_id = null,
    ends_at = now() + make_interval(secs => t.bid_seconds), seconds_left = null, last_result = null, updated_at = now() where tournament_id = p_tournament;
end $$;

-- One row lock per tournament serialises every bid, so two simultaneous bids can never both win.
create function public.place_bid(p_tournament uuid, p_team uuid, p_amount int) returns int
language plpgsql security definer set search_path = '' as $$
declare t public.tournaments; s public.auction_state; p public.tournament_players; tm public.teams; v_min int; v_spent int; v_squad int;
begin
  select * into s from public.auction_state where tournament_id = p_tournament for update;
  select * into tm from public.teams where id = p_team and tournament_id = p_tournament;
  if tm.id is null then raise exception 'TEAM_MISMATCH'; end if;
  if not (public.has_permission('auction.manage') or coalesce(tm.owner_user_id = auth.uid(), false)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if s.status is distinct from 'live' or s.current_player_id is null then raise exception 'AUCTION_NOT_LIVE'; end if;
  if s.ends_at < now() then raise exception 'TIME_UP'; end if;
  if s.current_team_id = p_team then raise exception 'ALREADY_LEADING'; end if;
  select * into t from public.tournaments where id = p_tournament;
  select * into p from public.tournament_players where id = s.current_player_id;
  v_min := case when s.current_bid is null then p.base_price else s.current_bid + t.bid_increment end;
  if p_amount < v_min then raise exception 'BID_TOO_LOW'; end if;
  select coalesce(sum(sold_price), 0), count(*) into v_spent, v_squad from public.tournament_players where team_id = p_team;
  if v_spent + p_amount > tm.purse then raise exception 'PURSE_EXCEEDED'; end if;
  if v_squad >= t.squad_max then raise exception 'SQUAD_FULL'; end if;
  insert into public.auction_bids (tournament_id, player_id, team_id, amount) values (p_tournament, p.id, p_team, p_amount);
  update public.auction_state set current_bid = p_amount, current_team_id = p_team, ends_at = now() + make_interval(secs => t.bid_seconds), updated_at = now() where tournament_id = p_tournament;
  return p_amount;
end $$;

create function public.auction_close_player(p_tournament uuid, p_sold boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.auction_state; p public.tournament_players; tm public.teams; v_user uuid;
begin
  perform public.require_permission('auction.manage');
  select * into s from public.auction_state where tournament_id = p_tournament for update;
  if s.current_player_id is null then raise exception 'AUCTION_NOT_LIVE'; end if;
  if p_sold and s.current_team_id is null then raise exception 'NO_BIDS'; end if;
  if not p_sold and s.current_team_id is not null then raise exception 'HAS_BIDS'; end if;
  select * into tm from public.teams where id = s.current_team_id;
  update public.tournament_players set status = case when p_sold then 'sold' else 'unsold' end,
    sold_price = case when p_sold then s.current_bid end, team_id = case when p_sold then s.current_team_id end
  where id = s.current_player_id returning * into p;
  update public.auction_state set current_player_id = null, current_bid = null, current_team_id = null, ends_at = null, updated_at = now(),
    last_result = jsonb_build_object('player_id', p.id, 'name_bn', p.name_bn, 'name_en', p.name_en, 'photo_url', p.photo_url, 'sold', p_sold,
      'price', p.sold_price, 'team_id', tm.id, 'team_bn', tm.name_bn, 'team_en', tm.name_en, 'color', tm.color, 'at', now())
  where tournament_id = p_tournament;
  if p_sold then
    select user_id into v_user from public.members where id = p.member_id;
    if v_user is not null then
      perform public.notify_user(v_user, 'auction', 'আপনি দল পেয়েছেন', 'You have a team', tm.name_bn || ' আপনাকে ৳' || p.sold_price || ' মূল্যে দলে নিয়েছে।',
        coalesce(nullif(tm.name_en, ''), tm.name_bn) || ' bought you for BDT ' || p.sold_price || '.', '/tournaments/' || p_tournament, true);
    end if;
  end if;
end $$;

create function public.auction_control(p_tournament uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.auction_state; t public.tournaments; v_player uuid;
begin
  perform public.require_permission('auction.manage');
  select * into s from public.auction_state where tournament_id = p_tournament for update;
  select * into t from public.tournaments where id = p_tournament;
  if s.tournament_id is null then raise exception 'AUCTION_NOT_LIVE'; end if;
  if p_action = 'pause' and s.status = 'live' then
    update public.auction_state set status = 'paused', seconds_left = greatest(1, extract(epoch from ends_at - now())::int), updated_at = now() where tournament_id = p_tournament;
  elsif p_action = 'resume' and s.status in ('paused', 'ended') then
    update public.auction_state set status = 'live', ends_at = case when current_player_id is not null then now() + make_interval(secs => coalesce(s.seconds_left, t.bid_seconds)) end, seconds_left = null, updated_at = now() where tournament_id = p_tournament;
  elsif p_action = 'extend' and s.current_player_id is not null then
    update public.auction_state set status = 'live', ends_at = now() + make_interval(secs => t.bid_seconds), updated_at = now() where tournament_id = p_tournament;
  elsif p_action = 'cancel_bid' and s.current_player_id is not null then
    delete from public.auction_bids where id = (select max(id) from public.auction_bids where player_id = s.current_player_id);
    update public.auction_state a set (current_bid, current_team_id) = (select b.amount, b.team_id from public.auction_bids b where b.player_id = s.current_player_id order by b.id desc limit 1),
      ends_at = now() + make_interval(secs => t.bid_seconds), updated_at = now() where a.tournament_id = p_tournament;
  elsif p_action = 'undo_last' and s.current_player_id is null and s.last_result is not null then
    v_player := (s.last_result ->> 'player_id')::uuid;
    update public.tournament_players set status = 'available', sold_price = null, team_id = null where id = v_player;
    delete from public.auction_bids where player_id = v_player;
    update public.auction_state set last_result = null, updated_at = now() where tournament_id = p_tournament;
  elsif p_action = 'end' and s.current_player_id is null then
    update public.auction_state set status = 'ended', last_result = null, updated_at = now() where tournament_id = p_tournament;
  else raise exception 'INVALID_STATUS'; end if;
end $$;

-- ============================================================
-- Matches
-- ============================================================
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  stage text not null default 'group' check (stage in ('group', 'round', 'quarter', 'semi', 'third_place', 'final')),
  round int not null default 1, bracket_pos int not null default 0, match_no int not null default 1,
  team_a_id uuid references public.teams (id) on delete restrict,
  team_b_id uuid references public.teams (id) on delete restrict,
  next_match_id uuid references public.matches (id) on delete set null,
  next_slot text check (next_slot in ('a', 'b')),
  scheduled_at timestamptz, venue_id uuid references public.venues (id) on delete set null,
  overs int, officials text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'abandoned')),
  toss_winner_id uuid references public.teams (id) on delete set null,
  toss_decision text check (toss_decision in ('bat', 'bowl')),
  score_a int not null default 0, score_b int not null default 0,
  sets jsonb not null default '[]'::jsonb,
  winner_team_id uuid references public.teams (id) on delete set null,
  result_type text check (result_type in ('runs', 'wickets', 'tie', 'draw', 'no_result', 'score', 'walkover')),
  result_margin int,
  mom_player_id uuid references public.tournament_players (id) on delete set null,
  started_at timestamptz, completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (team_a_id is null or team_a_id <> team_b_id)
);
create index matches_tournament_idx on public.matches (tournament_id, match_no);
create index matches_status_idx on public.matches (status, scheduled_at);

create table public.innings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  number int not null check (number in (1, 2)),
  batting_team_id uuid not null references public.teams (id) on delete restrict,
  bowling_team_id uuid not null references public.teams (id) on delete restrict,
  overs_limit int not null, max_wickets int not null default 10,
  runs int not null default 0, wickets int not null default 0, legal_balls int not null default 0, extras int not null default 0,
  target int,
  striker_id uuid references public.tournament_players (id) on delete set null,
  non_striker_id uuid references public.tournament_players (id) on delete set null,
  bowler_id uuid references public.tournament_players (id) on delete set null,
  is_closed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (match_id, number)
);

create table public.deliveries (
  id bigint generated always as identity primary key,
  innings_id uuid not null references public.innings (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  seq int not null, over_no int not null, ball_no int not null,
  striker_id uuid not null references public.tournament_players (id) on delete restrict,
  non_striker_id uuid references public.tournament_players (id) on delete restrict,
  bowler_id uuid not null references public.tournament_players (id) on delete restrict,
  runs_bat int not null default 0 check (runs_bat between 0 and 7),
  extra_type text check (extra_type in ('wide', 'noball', 'bye', 'legbye')),
  runs_extra int not null default 0 check (runs_extra between 0 and 8),
  wicket_type text check (wicket_type in ('bowled', 'caught', 'lbw', 'stumped', 'run_out', 'hit_wicket')),
  dismissed_id uuid references public.tournament_players (id) on delete restrict,
  fielder_id uuid references public.tournament_players (id) on delete set null,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (innings_id, seq),
  check ((wicket_type is null) = (dismissed_id is null))
);
create index deliveries_tournament_idx on public.deliveries (tournament_id);
create index deliveries_striker_idx on public.deliveries (striker_id);
create index deliveries_bowler_idx on public.deliveries (bowler_id);

create table public.match_events (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  player_id uuid references public.tournament_players (id) on delete set null,
  kind text not null check (kind in ('goal', 'penalty', 'own_goal', 'yellow', 'red')),
  minute int not null check (minute between 0 and 130),
  created_at timestamptz not null default now()
);
create index match_events_match_idx on public.match_events (match_id, minute);

-- Result list for generic sports (athletics, one-day events)
create table public.tournament_results (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  event_name text not null default '',
  position int not null check (position between 1 and 100),
  participant_name text not null, performance text not null default '',
  created_at timestamptz not null default now()
);
create index tournament_results_idx on public.tournament_results (tournament_id, event_name, position);

-- ---------- football score from events ----------
create function public.sync_football_score() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_match uuid := coalesce(new.match_id, old.match_id); m public.matches;
begin
  select * into m from public.matches where id = v_match for update;
  if m.id is null then return null; end if;
  if tg_op = 'INSERT' and (m.status <> 'live' or new.team_id not in (m.team_a_id, m.team_b_id)) then raise exception 'MATCH_NOT_LIVE'; end if;
  update public.matches set
    score_a = (select count(*) from public.match_events e where e.match_id = v_match and ((e.kind in ('goal', 'penalty') and e.team_id = m.team_a_id) or (e.kind = 'own_goal' and e.team_id = m.team_b_id))),
    score_b = (select count(*) from public.match_events e where e.match_id = v_match and ((e.kind in ('goal', 'penalty') and e.team_id = m.team_b_id) or (e.kind = 'own_goal' and e.team_id = m.team_a_id)))
  where id = v_match;
  return null;
end $$;
create trigger match_events_score after insert or delete on public.match_events for each row execute function public.sync_football_score();

-- ---------- knockout progression & champions ----------
create function public.advance_bracket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.winner_team_id is distinct from old.winner_team_id or new.status is distinct from old.status then
    if new.next_match_id is not null then
      if exists (select 1 from public.matches where id = new.next_match_id and status <> 'scheduled') then raise exception 'NEXT_MATCH_STARTED'; end if;
      update public.matches set
        team_a_id = case when new.next_slot = 'a' then case when new.status = 'completed' then new.winner_team_id end else team_a_id end,
        team_b_id = case when new.next_slot = 'b' then case when new.status = 'completed' then new.winner_team_id end else team_b_id end
      where id = new.next_match_id;
    end if;
    if new.stage = 'final' then
      update public.tournaments set
        champion_team_id = case when new.status = 'completed' then new.winner_team_id end,
        runner_up_team_id = case when new.status = 'completed' and new.winner_team_id is not null then case when new.winner_team_id = new.team_a_id then new.team_b_id else new.team_a_id end end,
        status = case when new.status = 'completed' and new.winner_team_id is not null then 'completed' when status = 'completed' then 'ongoing' else status end
      where id = new.tournament_id;
    end if;
  end if;
  return new;
end $$;
create trigger matches_advance after update on public.matches for each row execute function public.advance_bracket();

create function public.start_match(p_match uuid, p_toss_winner uuid default null, p_decision text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('scoring.manage');
  update public.matches set status = 'live', started_at = now(), toss_winner_id = p_toss_winner, toss_decision = p_decision
  where id = p_match and status = 'scheduled' and team_a_id is not null and team_b_id is not null
    and (p_toss_winner is null or p_toss_winner in (team_a_id, team_b_id));
  if not found then raise exception 'INVALID_STATUS'; end if;
  update public.tournaments t set status = 'ongoing' from public.matches m where m.id = p_match and t.id = m.tournament_id and t.status in ('draft', 'registration', 'auction');
end $$;

create function public.set_match_result(p_match uuid, p_status text, p_winner uuid, p_type text, p_score_a int default 0, p_score_b int default 0, p_sets jsonb default '[]'::jsonb, p_mom uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches; v_engine text;
begin
  perform public.require_permission('scoring.manage');
  select * into m from public.matches where id = p_match for update;
  if not found or p_status not in ('live', 'completed', 'abandoned') then raise exception 'INVALID_STATUS'; end if;
  if p_winner is not null and p_winner not in (m.team_a_id, m.team_b_id) then raise exception 'TEAM_MISMATCH'; end if;
  if p_status = 'completed' and p_winner is null and m.next_match_id is not null then raise exception 'WINNER_REQUIRED'; end if;
  select s.engine into v_engine from public.tournaments t join public.sports s on s.key = t.sport_key where t.id = m.tournament_id;
  update public.matches set status = p_status, winner_team_id = case when p_status = 'completed' then p_winner end,
    result_type = case when p_status = 'abandoned' then 'no_result' when p_status = 'completed' then p_type end,
    result_margin = null,
    score_a = case when v_engine in ('cricket', 'football') then score_a else p_score_a end,
    score_b = case when v_engine in ('cricket', 'football') then score_b else p_score_b end,
    sets = p_sets, mom_player_id = coalesce(p_mom, mom_player_id),
    started_at = coalesce(started_at, now()), completed_at = case when p_status <> 'live' then now() end
  where id = p_match;
end $$;

create function public.set_man_of_match(p_match uuid, p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('scoring.manage');
  update public.matches m set mom_player_id = p_player where m.id = p_match and m.status = 'completed'
    and exists (select 1 from public.tournament_players p where p.id = p_player and p.team_id in (m.team_a_id, m.team_b_id));
  if not found then raise exception 'INVALID_STATUS'; end if;
end $$;

-- ============================================================
-- Ball-by-ball cricket engine
-- ============================================================
create function public.assert_in_team(p_player uuid, p_team uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_player is not null and not exists (select 1 from public.tournament_players where id = p_player and team_id = p_team) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
end $$;

create function public.start_innings(p_match uuid, p_batting uuid, p_striker uuid, p_non_striker uuid, p_bowler uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.matches; t public.tournaments; prev public.innings; v_no int; v_bowling uuid; v_id uuid;
begin
  perform public.require_permission('scoring.manage');
  select * into m from public.matches where id = p_match for update;
  if m.status is distinct from 'live' then raise exception 'MATCH_NOT_LIVE'; end if;
  if p_batting not in (m.team_a_id, m.team_b_id) then raise exception 'TEAM_MISMATCH'; end if;
  if p_striker = p_non_striker then raise exception 'SAME_BATTER'; end if;
  select * into t from public.tournaments where id = m.tournament_id;
  select * into prev from public.innings where match_id = p_match order by number desc limit 1;
  v_no := coalesce(prev.number, 0) + 1;
  if v_no > 2 or (prev.id is not null and (not prev.is_closed or prev.batting_team_id = p_batting)) then raise exception 'INVALID_STATUS'; end if;
  v_bowling := case when p_batting = m.team_a_id then m.team_b_id else m.team_a_id end;
  perform public.assert_in_team(p_striker, p_batting); perform public.assert_in_team(p_non_striker, p_batting); perform public.assert_in_team(p_bowler, v_bowling);
  insert into public.innings (match_id, tournament_id, number, batting_team_id, bowling_team_id, overs_limit, max_wickets, target, striker_id, non_striker_id, bowler_id)
  values (p_match, m.tournament_id, v_no, p_batting, v_bowling, coalesce(m.overs, t.overs_per_innings), greatest(t.players_per_side - 1, 1), prev.runs + 1, p_striker, p_non_striker, p_bowler)
  returning id into v_id;
  return v_id;
end $$;

create function public.recalc_innings(p_innings uuid) returns public.innings
language sql security definer set search_path = '' as $$
  update public.innings i set runs = d.runs, wickets = d.wickets, legal_balls = d.legal, extras = d.extras, updated_at = now()
  from (select coalesce(sum(runs_bat + runs_extra), 0) as runs, count(wicket_type) as wickets,
          count(*) filter (where extra_type is null or extra_type not in ('wide', 'noball')) as legal, coalesce(sum(runs_extra), 0) as extras
        from public.deliveries where innings_id = p_innings) d
  where i.id = p_innings returning i.*;
$$;

create function public.finish_cricket_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.innings; b public.innings;
begin
  select * into a from public.innings where match_id = p_match and number = 1;
  select * into b from public.innings where match_id = p_match and number = 2;
  if b.id is null or not b.is_closed then return; end if;
  update public.matches set status = 'completed', completed_at = now(),
    winner_team_id = case when b.runs > a.runs then b.batting_team_id when b.runs < a.runs then a.batting_team_id end,
    result_type = case when b.runs > a.runs then 'wickets' when b.runs < a.runs then 'runs' else 'tie' end,
    result_margin = case when b.runs > a.runs then b.max_wickets - b.wickets when b.runs < a.runs then a.runs - b.runs end
  where id = p_match;
end $$;

create function public.record_ball(
  p_innings uuid, p_runs int, p_extra text default null, p_extra_runs int default 0,
  p_wicket text default null, p_dismissed uuid default null, p_fielder uuid default null, p_next_batter uuid default null
) returns public.innings
language plpgsql security definer set search_path = '' as $$
declare i public.innings; m public.matches; v_legal boolean; v_extra int; v_s uuid; v_n uuid; v_b uuid; v_tmp uuid; v_seq int;
begin
  perform public.require_permission('scoring.manage');
  select * into i from public.innings where id = p_innings for update;
  if not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  select * into m from public.matches where id = i.match_id;
  if m.status <> 'live' then raise exception 'MATCH_NOT_LIVE'; end if;
  if i.striker_id is null or i.non_striker_id is null then raise exception 'SELECT_BATTER'; end if;
  if i.bowler_id is null then raise exception 'SELECT_BOWLER'; end if;
  if p_extra in ('wide', 'bye', 'legbye') and p_runs <> 0 then raise exception 'INVALID_BALL'; end if;
  if p_extra in ('bye', 'legbye') and p_extra_runs < 1 then raise exception 'INVALID_BALL'; end if;
  if (p_extra is null or p_extra = 'noball') and p_extra_runs <> 0 then raise exception 'INVALID_BALL'; end if;
  if p_wicket is not null then
    p_dismissed := coalesce(p_dismissed, i.striker_id);
    if p_dismissed not in (i.striker_id, i.non_striker_id) then raise exception 'INVALID_BALL'; end if;
    if p_wicket <> 'run_out' and (p_dismissed <> i.striker_id or p_runs + p_extra_runs > 0) then raise exception 'INVALID_BALL'; end if;
    if (p_extra = 'noball' and p_wicket <> 'run_out') or (p_extra = 'wide' and p_wicket not in ('run_out', 'stumped', 'hit_wicket')) then raise exception 'INVALID_BALL'; end if;
    if p_wicket = 'caught' and p_extra is not null then raise exception 'INVALID_BALL'; end if;
    perform public.assert_in_team(p_fielder, i.bowling_team_id);
  end if;

  v_legal := p_extra is null or p_extra in ('bye', 'legbye');
  v_extra := p_extra_runs + case when p_extra in ('wide', 'noball') then 1 else 0 end;
  select coalesce(max(seq), 0) + 1 into v_seq from public.deliveries where innings_id = p_innings;
  insert into public.deliveries (innings_id, match_id, tournament_id, seq, over_no, ball_no, striker_id, non_striker_id, bowler_id, runs_bat, extra_type, runs_extra, wicket_type, dismissed_id, fielder_id)
  values (p_innings, i.match_id, i.tournament_id, v_seq, i.legal_balls / 6, i.legal_balls % 6 + 1, i.striker_id, i.non_striker_id, i.bowler_id, p_runs, p_extra, v_extra, p_wicket,
    case when p_wicket is not null then p_dismissed end, case when p_wicket in ('caught', 'stumped', 'run_out') then p_fielder end);

  v_s := i.striker_id; v_n := i.non_striker_id; v_b := i.bowler_id;
  if (p_runs + p_extra_runs) % 2 = 1 then v_tmp := v_s; v_s := v_n; v_n := v_tmp; end if;
  if p_wicket is not null then
    if p_next_batter is not null then
      perform public.assert_in_team(p_next_batter, i.batting_team_id);
      if p_next_batter in (i.striker_id, i.non_striker_id) or exists (select 1 from public.deliveries where innings_id = p_innings and dismissed_id = p_next_batter) then raise exception 'BATTER_OUT'; end if;
    end if;
    if v_s = p_dismissed then v_s := p_next_batter; else v_n := p_next_batter; end if;
  end if;
  i := public.recalc_innings(p_innings);
  if v_legal and i.legal_balls % 6 = 0 then v_tmp := v_s; v_s := v_n; v_n := v_tmp; v_b := null; end if;

  update public.innings set striker_id = v_s, non_striker_id = v_n, bowler_id = v_b,
    is_closed = (wickets >= max_wickets or legal_balls >= overs_limit * 6 or (target is not null and runs >= target))
  where id = p_innings returning * into i;
  if i.is_closed and i.number = 2 then perform public.finish_cricket_match(i.match_id); end if;
  return i;
end $$;

create function public.undo_ball(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.innings; d public.deliveries;
begin
  perform public.require_permission('scoring.manage');
  select * into i from public.innings where match_id = p_match order by number desc limit 1 for update;
  if not found then raise exception 'NOTHING_TO_UNDO'; end if;
  select * into d from public.deliveries where innings_id = i.id order by seq desc limit 1;
  if not found then
    if i.number = 2 then delete from public.innings where id = i.id; return; end if;
    raise exception 'NOTHING_TO_UNDO';
  end if;
  delete from public.deliveries where id = d.id;
  update public.innings set striker_id = d.striker_id, non_striker_id = d.non_striker_id, bowler_id = d.bowler_id, is_closed = false where id = i.id;
  perform public.recalc_innings(i.id);
  update public.matches set status = 'live', winner_team_id = null, result_type = null, result_margin = null, mom_player_id = null, completed_at = null where id = p_match and status = 'completed';
end $$;

create function public.set_crease(p_innings uuid, p_striker uuid, p_non_striker uuid, p_bowler uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.innings; v_last uuid; v_over int;
begin
  perform public.require_permission('scoring.manage');
  select * into i from public.innings where id = p_innings for update;
  if not found or i.is_closed then raise exception 'INNINGS_CLOSED'; end if;
  if p_striker = p_non_striker then raise exception 'SAME_BATTER'; end if;
  perform public.assert_in_team(p_striker, i.batting_team_id); perform public.assert_in_team(p_non_striker, i.batting_team_id); perform public.assert_in_team(p_bowler, i.bowling_team_id);
  if exists (select 1 from public.deliveries where innings_id = p_innings and dismissed_id in (p_striker, p_non_striker)) then raise exception 'BATTER_OUT'; end if;
  select bowler_id, over_no into v_last, v_over from public.deliveries where innings_id = p_innings order by seq desc limit 1;
  if p_bowler = v_last and v_over < i.legal_balls / 6 then raise exception 'CONSECUTIVE_OVER'; end if;
  update public.innings set striker_id = p_striker, non_striker_id = p_non_striker, bowler_id = p_bowler, updated_at = now() where id = p_innings;
end $$;

create function public.close_innings(p_innings uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.innings;
begin
  perform public.require_permission('scoring.manage');
  update public.innings set is_closed = true, updated_at = now() where id = p_innings and not is_closed returning * into i;
  if not found then raise exception 'INNINGS_CLOSED'; end if;
  if i.number = 2 then perform public.finish_cricket_match(i.match_id); end if;
end $$;

-- ============================================================
-- Derived tables: always computed from source rows, never typed in
-- ============================================================
create view public.batting_card with (security_invoker = on) as
with faced as (
  select innings_id, match_id, tournament_id, striker_id as player_id, min(seq) as first_seq, sum(runs_bat)::int as runs,
    count(*) filter (where extra_type is distinct from 'wide')::int as balls,
    count(*) filter (where runs_bat = 4)::int as fours, count(*) filter (where runs_bat = 6)::int as sixes
  from public.deliveries group by 1, 2, 3, 4
), present as (
  select innings_id, match_id, tournament_id, player_id, min(seq) as first_seq from (
    select innings_id, match_id, tournament_id, striker_id as player_id, seq * 2 as seq from public.deliveries
    union all select innings_id, match_id, tournament_id, non_striker_id, seq * 2 + 1 from public.deliveries where non_striker_id is not null) x
  group by 1, 2, 3, 4
)
select p.innings_id, p.match_id, p.tournament_id, p.player_id, p.first_seq as position, coalesce(f.runs, 0) as runs, coalesce(f.balls, 0) as balls,
  coalesce(f.fours, 0) as fours, coalesce(f.sixes, 0) as sixes, w.wicket_type, w.bowler_id, w.fielder_id
from present p left join faced f on f.innings_id = p.innings_id and f.player_id = p.player_id
left join public.deliveries w on w.innings_id = p.innings_id and w.dismissed_id = p.player_id;

create view public.bowling_card with (security_invoker = on) as
select innings_id, match_id, tournament_id, bowler_id as player_id, min(seq) as position,
  count(*) filter (where extra_type is null or extra_type not in ('wide', 'noball'))::int as balls,
  sum(runs_bat + case when extra_type in ('wide', 'noball') then runs_extra else 0 end)::int as runs,
  count(*) filter (where wicket_type is not null and wicket_type <> 'run_out')::int as wickets,
  count(*) filter (where extra_type = 'wide')::int as wides, count(*) filter (where extra_type = 'noball')::int as noballs
from public.deliveries group by 1, 2, 3, 4;

create view public.player_stats with (security_invoker = on) as
select p.id as player_id, p.tournament_id, p.member_id, p.name_bn, p.name_en, p.photo_url, p.team_id, t.name_bn as team_bn, t.name_en as team_en, t.short_name, t.color,
  coalesce(b.innings, 0) as innings, coalesce(b.runs, 0) as runs, coalesce(b.balls, 0) as balls, coalesce(b.hs, 0) as highest,
  coalesce(b.fours, 0) as fours, coalesce(b.sixes, 0) as sixes,
  case when b.outs > 0 then round(b.runs::numeric / b.outs, 2) end as average,
  case when b.balls > 0 then round(b.runs * 100.0 / b.balls, 2) end as strike_rate,
  coalesce(w.balls, 0) as balls_bowled, coalesce(w.runs, 0) as runs_conceded, coalesce(w.wickets, 0) as wickets,
  case when w.balls > 0 then round(w.runs * 6.0 / w.balls, 2) end as economy,
  (select count(*) from public.deliveries d where d.fielder_id = p.id and d.wicket_type = 'caught')::int as catches,
  (select count(*) from public.matches m where m.mom_player_id = p.id)::int as mom_awards,
  (select count(*) from public.match_events e where e.player_id = p.id and e.kind in ('goal', 'penalty'))::int as goals,
  (select count(*) from public.match_events e where e.player_id = p.id and e.kind = 'yellow')::int as yellows,
  (select count(*) from public.match_events e where e.player_id = p.id and e.kind = 'red')::int as reds
from public.tournament_players p
left join public.teams t on t.id = p.team_id
left join lateral (select count(*)::int as innings, sum(runs)::int as runs, sum(balls)::int as balls, max(runs) as hs, count(wicket_type)::int as outs, sum(fours)::int as fours, sum(sixes)::int as sixes from public.batting_card c where c.player_id = p.id) b on true
left join lateral (select sum(balls)::int as balls, sum(runs)::int as runs, sum(wickets)::int as wickets from public.bowling_card c where c.player_id = p.id) w on true;

create view public.points_table with (security_invoker = on) as
with played as (
  select m.*, x.team_id, x.gf, x.ga from public.matches m
  cross join lateral (values (m.team_a_id, m.score_a, m.score_b), (m.team_b_id, m.score_b, m.score_a)) x(team_id, gf, ga)
  where m.stage = 'group' and m.status in ('completed', 'abandoned')
), base as (
  select team_id, count(*)::int as played,
    count(*) filter (where winner_team_id = team_id)::int as won,
    count(*) filter (where winner_team_id is not null and winner_team_id <> team_id)::int as lost,
    count(*) filter (where winner_team_id is null)::int as tied,
    sum(gf)::int as gf, sum(ga)::int as ga
  from played group by team_id
), rates as (
  select p.team_id,
    sum(i.runs) filter (where i.batting_team_id = p.team_id) as rf,
    sum(case when i.wickets >= i.max_wickets then i.overs_limit * 6 else i.legal_balls end) filter (where i.batting_team_id = p.team_id) as bf,
    sum(i.runs) filter (where i.bowling_team_id = p.team_id) as ra,
    sum(case when i.wickets >= i.max_wickets then i.overs_limit * 6 else i.legal_balls end) filter (where i.bowling_team_id = p.team_id) as bb
  from played p join public.innings i on i.match_id = p.id where p.status = 'completed' group by p.team_id
)
select t.id as team_id, t.tournament_id, t.name_bn, t.name_en, t.short_name, t.logo_url, t.color, t.group_name,
  coalesce(b.played, 0) as played, coalesce(b.won, 0) as won, coalesce(b.lost, 0) as lost, coalesce(b.tied, 0) as tied,
  coalesce(b.gf, 0) as gf, coalesce(b.ga, 0) as ga, coalesce(b.gf - b.ga, 0) as gd,
  coalesce(b.won * tr.points_win + b.tied * tr.points_tie, 0) as points,
  coalesce(round((case when r.bf > 0 then r.rf * 6.0 / r.bf else 0 end - case when r.bb > 0 then r.ra * 6.0 / r.bb else 0 end)::numeric, 3), 0) as nrr
from public.teams t join public.tournaments tr on tr.id = t.tournament_id
left join base b on b.team_id = t.id left join rates r on r.team_id = t.id;

create view public.match_list with (security_invoker = on) as
select m.*, t.name_bn as tournament_bn, t.name_en as tournament_en, t.sport_key, t.year, s.engine, t.status as tournament_status,
  a.name_bn as a_bn, a.name_en as a_en, a.short_name as a_short, a.color as a_color, a.logo_url as a_logo,
  b.name_bn as b_bn, b.name_en as b_en, b.short_name as b_short, b.color as b_color, b.logo_url as b_logo,
  v.name_bn as venue_bn, v.name_en as venue_en, p.name_bn as mom_bn, p.name_en as mom_en,
  (select jsonb_agg(jsonb_build_object('team_id', i.batting_team_id, 'runs', i.runs, 'wickets', i.wickets, 'balls', i.legal_balls, 'target', i.target, 'overs', i.overs_limit) order by i.number) from public.innings i where i.match_id = m.id) as innings
from public.matches m join public.tournaments t on t.id = m.tournament_id join public.sports s on s.key = t.sport_key
left join public.teams a on a.id = m.team_a_id left join public.teams b on b.id = m.team_b_id
left join public.venues v on v.id = m.venue_id left join public.tournament_players p on p.id = m.mom_player_id;

create view public.tournament_list with (security_invoker = on) as
select t.*, s.name_bn as sport_bn, s.name_en as sport_en, s.engine, v.name_bn as venue_bn, v.name_en as venue_en,
  c.name_bn as champion_bn, c.name_en as champion_en, r.name_bn as runner_bn, r.name_en as runner_en, bp.name_bn as best_bn, bp.name_en as best_en,
  (select count(*) from public.teams x where x.tournament_id = t.id)::int as team_count,
  (select count(*) from public.matches x where x.tournament_id = t.id)::int as match_count,
  (select count(*) from public.tournament_players x where x.tournament_id = t.id and x.status <> 'withdrawn')::int as player_count
from public.tournaments t join public.sports s on s.key = t.sport_key
left join public.venues v on v.id = t.venue_id left join public.teams c on c.id = t.champion_team_id
left join public.teams r on r.id = t.runner_up_team_id left join public.tournament_players bp on bp.id = t.best_player_id;

-- ---------- public counters, reports, reminders ----------
create function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'members', (select count(*) from public.members where verification_status = 'approved' and is_active),
    'tournaments', (select count(*) from public.tournaments where status not in ('draft', 'cancelled')),
    'matches', (select count(*) from public.matches where status = 'completed'),
    'years', extract(year from public.local_today())::int - (select founded_year from public.club_profile where id = 1));
$$;

create view public.report_member_growth with (security_invoker = on) as
select to_char(date_trunc('month', joined_date), 'YYYY-MM') as month, count(*)::int as joined, sum(count(*)) over (order by date_trunc('month', joined_date))::int as total
from public.members where verification_status = 'approved' group by date_trunc('month', joined_date);

create view public.report_area_distribution with (security_invoker = on) as
select a.id, a.name_bn, a.name_en, a.sort_order, count(m.id)::int as members, count(m.id) filter (where m.membership_type in ('player', 'both'))::int as players
from public.areas a left join public.members m on m.area_id = a.id and m.verification_status = 'approved' group by a.id;

create view public.report_finance_monthly with (security_invoker = on) as
select to_char(occurred_on, 'YYYY-MM') as month, coalesce(sum(amount) filter (where kind = 'income'), 0) as income, coalesce(sum(amount) filter (where kind = 'expense'), 0) as expense
from public.finance_transactions where voided_at is null group by 1;

create view public.report_finance_category with (security_invoker = on) as
select extract(year from occurred_on)::int as year, kind, category, sum(amount) as amount, count(*)::int as entries
from public.finance_transactions where voided_at is null group by 1, 2, 3;

create view public.report_tournaments with (security_invoker = on) as
select t.id, t.name_bn, t.name_en, t.year, t.sport_key, t.status,
  (select count(*) from public.teams x where x.tournament_id = t.id)::int as teams,
  (select count(*) from public.tournament_players x where x.tournament_id = t.id and x.status <> 'withdrawn')::int as players,
  (select count(*) from public.matches x where x.tournament_id = t.id and x.status = 'completed')::int as completed,
  (select count(*) from public.matches x where x.tournament_id = t.id)::int as matches,
  coalesce((select sum(amount) from public.finance_transactions f where f.tournament_id = t.id and f.kind = 'income' and f.voided_at is null), 0) as income,
  coalesce((select sum(amount) from public.finance_transactions f where f.tournament_id = t.id and f.kind = 'expense' and f.voided_at is null), 0) as expense
from public.tournaments t;

create view public.report_attendance with (security_invoker = on) as
select m.id, m.full_name_bn, m.full_name_en, m.membership_id, count(a.event_id)::int as marked, count(a.event_id) filter (where a.status in ('present', 'late'))::int as attended
from public.members m join public.attendance_records a on a.member_id = m.id group by m.id;

create function public.enqueue_match_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in
    select m.id, m.scheduled_at, mb.user_id, mb.id as member_id, a.name_bn as a_bn, b.name_bn as b_bn, coalesce(nullif(a.name_en, ''), a.name_bn) as a_en, coalesce(nullif(b.name_en, ''), b.name_bn) as b_en
    from public.matches m join public.teams a on a.id = m.team_a_id join public.teams b on b.id = m.team_b_id
    join public.tournament_players p on p.team_id in (a.id, b.id) join public.members mb on mb.id = p.member_id and mb.user_id is not null
    where m.status = 'scheduled' and m.scheduled_at between now() and now() + interval '26 hours'
  loop
    perform public.notify_user(r.user_id, 'match', 'ম্যাচ রিমাইন্ডার', 'Match reminder',
      r.a_bn || ' বনাম ' || r.b_bn || ', ' || to_char(r.scheduled_at at time zone 'Asia/Dhaka', 'DD/MM HH12:MI AM'),
      r.a_en || ' vs ' || r.b_en || ', ' || to_char(r.scheduled_at at time zone 'Asia/Dhaka', 'DD/MM HH12:MI AM'), '/matches/' || r.id, true, 'match:' || r.id || ':' || r.member_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- triggers, RLS ----------
do $$ declare t text; begin
  foreach t in array array['tournaments','teams','tournament_players','matches','tournament_results','venues'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
  foreach t in array array['sports','venues','tournaments','teams','tournament_players','auction_state','auction_bids','matches','innings','deliveries','match_events','tournament_results'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['venues','teams','tournament_players','matches','tournament_results'] loop
    execute format('create policy %I on public.%I for all to authenticated using ((select public.has_permission(''tournaments.manage'')) or (select public.has_permission(''sports.manage'')))', t || '_write', t);
  end loop;
  foreach t in array array['sports','venues','teams','tournament_players','auction_state','auction_bids','matches','innings','deliveries','match_events','tournament_results'] loop
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
  end loop;
end $$;
create policy sports_write on public.sports for all to authenticated using ((select public.has_permission('sports.manage')));
create policy tournaments_read on public.tournaments for select using (status <> 'draft' or (select public.is_staff()));
create policy tournaments_write on public.tournaments for all to authenticated using ((select public.has_permission('tournaments.manage')) or (select public.has_permission('sports.manage')));
create policy match_events_write on public.match_events for all to authenticated using ((select public.has_permission('scoring.manage')));
