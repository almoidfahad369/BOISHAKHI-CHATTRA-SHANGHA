-- ============================================================
-- Fair team lottery for BPL seasons and general tournaments. Super Admin only.
-- The draw is made here, in the database, from a random seed whose SHA-256 is published first.
-- After confirmation the seed itself is shown, so anyone can repeat the shuffle and check it.
-- ============================================================
create table public.lottery_sessions (
  id uuid primary key default gen_random_uuid(),
  bpl_season_id uuid references public.bpl_seasons (id) on delete restrict,
  tournament_id uuid references public.tournaments (id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'running', 'preview', 'confirmed', 'reset')),
  seed text, seed_hash text,
  pool_size int not null default 0, unassigned int not null default 0, teams_json jsonb not null default '[]',
  override_reason text,
  created_by uuid references public.users (id) on delete set null, created_at timestamptz not null default now(),
  started_at timestamptz, confirmed_at timestamptz, confirmed_by uuid references public.users (id) on delete set null,
  check (num_nonnulls(bpl_season_id, tournament_id) = 1)
);
create unique index lottery_one_open on public.lottery_sessions (coalesce(bpl_season_id, tournament_id)) where status in ('draft', 'running', 'preview');
create table public.lottery_assignments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.lottery_sessions (id) on delete cascade,
  draw_no int not null,
  bpl_player_id uuid references public.bpl_players (id) on delete cascade, player_id uuid references public.tournament_players (id) on delete cascade,
  bpl_team_id uuid references public.bpl_teams (id) on delete cascade, team_id uuid references public.teams (id) on delete cascade,
  revealed_at timestamptz, changed_reason text, first_team_id uuid,
  unique (session_id, draw_no), unique (session_id, bpl_player_id), unique (session_id, player_id),
  check (num_nonnulls(bpl_player_id, player_id) = 1), check (num_nonnulls(bpl_team_id, team_id) = 1)
);
create table public.lottery_audit (
  id bigint generated always as identity primary key,
  session_id uuid references public.lottery_sessions (id) on delete set null,
  action text not null, data jsonb, reason text,
  actor_id uuid references public.users (id) on delete set null, created_at timestamptz not null default now()
);
create index lottery_audit_session_idx on public.lottery_audit (session_id, created_at desc);
alter table public.team_roles add foreign key (lottery_session_id) references public.lottery_sessions (id) on delete set null;

create function public.lottery_log(p_session uuid, p_action text, p_data jsonb, p_reason text) returns void
language sql security definer set search_path = '' as $$
  insert into public.lottery_audit (session_id, action, data, reason, actor_id) values (p_session, p_action, p_data, nullif(trim(p_reason), ''), (select id from public.users where id = auth.uid()));
$$;

-- A whole number from 0 to p_max - 1, every value equally likely (rejection sampling on 48 bits of SHA-256).
create function public.lottery_number(p_seed text, p_counter int, p_max int) returns int
language plpgsql immutable set search_path = '' as $$
declare h bytea; v bigint; v_try int := 0; v_limit bigint := 281474976710656 - 281474976710656 % p_max;
begin
  loop
    h := sha256(convert_to(p_seed || ':' || p_counter || ':' || v_try, 'UTF8'));
    v := (get_byte(h, 0)::bigint << 40) + (get_byte(h, 1)::bigint << 32) + (get_byte(h, 2)::bigint << 24) + (get_byte(h, 3) << 16) + (get_byte(h, 4) << 8) + get_byte(h, 5);
    if v < v_limit then return v % p_max; end if;
    v_try := v_try + 1;
  end loop;
end $$;
create function public.lottery_shuffle(p_ids uuid[], p_seed text, p_from int) returns uuid[]
language plpgsql immutable set search_path = '' as $$
declare n int := coalesce(cardinality(p_ids), 0); j int; v uuid;
begin
  for i in reverse n..2 loop j := 1 + public.lottery_number(p_seed, p_from + n - i, i); v := p_ids[i]; p_ids[i] := p_ids[j]; p_ids[j] := v; end loop;
  return p_ids;
end $$;

create function public.lottery_pool(p_season uuid, p_tournament uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when p_season is not null then (select array_agg(p.id order by p.id) from public.bpl_players p where p.season_id = p_season and p.team_id is null and p.availability_status <> 'withdrawn'
      and not exists (select 1 from public.bpl_teams t where t.season_id = p_season and t.deleted_at is null and t.team_admin_id = p.member_id))
    else (select array_agg(p.id order by p.id) from public.tournament_players p where p.tournament_id = p_tournament and p.team_id is null and p.status in ('available', 'unsold')
      and not exists (select 1 from public.teams t where t.tournament_id = p_tournament and t.team_admin_id = p.member_id)) end;
$$;
create function public.lottery_teams(p_season uuid, p_tournament uuid) returns table (id uuid, name_bn text, name_en text, short_name text, color text, logo_url text, size int, cap int, captain_bn text, captain_en text, admin_bn text, admin_en text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.name_en, t.short_name, t.color, t.logo_url, public.bpl_squad_size(t.id), coalesce(t.max_squad_size, (s.settings_json ->> 'squad_max')::int, 15), c.name_bn, c.name_en, a.full_name_bn, a.full_name_en
  from public.bpl_teams t join public.bpl_seasons s on s.id = t.season_id left join public.bpl_players c on c.id = t.captain_player_id left join public.members a on a.id = t.team_admin_id where t.season_id = p_season and t.deleted_at is null
  union all
  select t.id, t.name_bn, t.name_en, t.short_name, t.color, t.logo_url, public.squad_size(t.id), coalesce(t.max_squad_size, s.squad_max), c.name_bn, c.name_en, a.full_name_bn, a.full_name_en
  from public.teams t join public.tournaments s on s.id = t.tournament_id left join public.tournament_players c on c.id = t.captain_player_id left join public.members a on a.id = t.team_admin_id where t.tournament_id = p_tournament;
$$;
create function public.lottery_deadline(p_season uuid, p_tournament uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when p_season is not null then (select ((settings_json ->> 'registration_deadline')::date + 1)::timestamp at time zone 'Asia/Dhaka' from public.bpl_seasons where id = p_season) else (select registration_deadline from public.tournaments where id = p_tournament) end;
$$;

-- Everything the lottery page shows. Names not yet revealed are left out, also for the Super Admin.
create function public.lottery_view(p_season uuid, p_tournament uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.lottery_sessions; v_deadline timestamptz := public.lottery_deadline(p_season, p_tournament);
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where coalesce(bpl_season_id, tournament_id) = coalesce(p_season, p_tournament) and status <> 'reset' order by created_at desc limit 1;
  return jsonb_build_object(
    'teams', (select coalesce(jsonb_agg(to_jsonb(t) order by t.name_bn), '[]') from public.lottery_teams(p_season, p_tournament) t),
    'pool', coalesce(cardinality(public.lottery_pool(p_season, p_tournament)), 0), 'deadline', v_deadline, 'deadline_passed', coalesce(v_deadline <= now(), false),
    'session', case when s.id is not null then to_jsonb(s) - 'seed' || jsonb_build_object('seed', case when s.status = 'confirmed' then s.seed end, 'revealed', (select count(*) from public.lottery_assignments where session_id = s.id and revealed_at is not null), 'total', (select count(*) from public.lottery_assignments where session_id = s.id)) end,
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'draw_no', a.draw_no, 'player_id', coalesce(a.bpl_player_id, a.player_id), 'team_id', coalesce(a.bpl_team_id, a.team_id), 'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en), 'role', coalesce(b.playing_role, g.role), 'changed_reason', a.changed_reason) order by a.draw_no), '[]')
      from public.lottery_assignments a left join public.bpl_players b on b.id = a.bpl_player_id left join public.tournament_players g on g.id = a.player_id where a.session_id = s.id and a.revealed_at is not null),
    'audit', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (select l.action, l.reason, l.data, l.created_at, u.full_name as by from public.lottery_audit l join public.lottery_sessions z on z.id = l.session_id left join public.users u on u.id = l.actor_id
      where coalesce(z.bpl_season_id, z.tournament_id) = coalesce(p_season, p_tournament) and l.action <> 'reveal' order by l.created_at desc limit 30) x));
end $$;

create function public.lottery_create(p_season uuid, p_tournament uuid, p_override text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_deadline timestamptz := public.lottery_deadline(p_season, p_tournament); v_early boolean;
begin
  perform public.require_permission('lottery.manage');
  v_early := v_deadline is null or v_deadline > now();
  if v_early then if length(trim(coalesce(p_override, ''))) < 5 then raise exception 'DEADLINE_OPEN'; end if; end if;
  begin
    insert into public.lottery_sessions (bpl_season_id, tournament_id, override_reason, created_by) values (p_season, p_tournament, case when v_early then trim(p_override) end, auth.uid()) returning id into v_id;
  exception when unique_violation then raise exception 'LOTTERY_OPEN'; end;
  perform public.lottery_log(v_id, case when v_early then 'created_early' else 'created' end, jsonb_build_object('deadline', v_deadline), p_override);
  return v_id;
end $$;

create function public.lottery_start(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.lottery_sessions; v_seed text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
  v_pool uuid[]; v_teams uuid[]; v_size int[]; v_cap int[]; v_quota int[]; n int; k int; v_left int; v_best int; v_no int := 0; v_round int; v_bpl boolean;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'draft' then raise exception 'INVALID_STATUS'; end if;
  v_bpl := s.bpl_season_id is not null;
  if v_bpl and exists (select 1 from public.bpl_seasons where id = s.bpl_season_id and archived_at is not null) then raise exception 'SEASON_ARCHIVED'; end if;
  if exists (select 1 from public.lottery_teams(s.bpl_season_id, s.tournament_id) where captain_bn is null or admin_bn is null) then raise exception 'LOTTERY_ROLES_MISSING'; end if;
  v_pool := public.lottery_pool(s.bpl_season_id, s.tournament_id); n := coalesce(cardinality(v_pool), 0);
  select array_agg(id order by id) into v_teams from public.lottery_teams(s.bpl_season_id, s.tournament_id); k := coalesce(cardinality(v_teams), 0);
  if k < 2 then raise exception 'LOTTERY_FEW_TEAMS'; end if;
  if n < k then raise exception 'LOTTERY_FEW_PLAYERS'; end if;

  v_pool := public.lottery_shuffle(v_pool, v_seed, 0); v_teams := public.lottery_shuffle(v_teams, v_seed, 1000000);
  select array_agg(t.size order by x.n), array_agg(t.cap order by x.n) into v_size, v_cap from unnest(v_teams) with ordinality x(id, n) join public.lottery_teams(s.bpl_season_id, s.tournament_id) t on t.id = x.id;
  v_left := n;
  for i in 1..k loop v_quota[i] := greatest(0, least(n / k, v_cap[i] - v_size[i])); v_left := v_left - v_quota[i]; end loop;
  -- The remainder, and places full teams could not take, go one by one to the smallest squad. The shuffled order settles ties.
  while v_left > 0 loop
    v_best := null;
    for i in 1..k loop if v_size[i] + v_quota[i] < v_cap[i] and (v_best is null or v_size[i] + v_quota[i] < v_size[v_best] + v_quota[v_best]) then v_best := i; end if; end loop;
    exit when v_best is null;
    v_quota[v_best] := v_quota[v_best] + 1; v_left := v_left - 1;
  end loop;
  if v_left = n then raise exception 'SQUAD_FULL'; end if;
  for v_round in 1..(select max(q) from unnest(v_quota) q) loop
    for i in 1..k loop
      continue when v_quota[i] < v_round;
      v_no := v_no + 1;
      insert into public.lottery_assignments (session_id, draw_no, bpl_player_id, player_id, bpl_team_id, team_id, first_team_id)
      values (p_session, v_no, case when v_bpl then v_pool[v_no] end, case when not v_bpl then v_pool[v_no] end, case when v_bpl then v_teams[i] end, case when not v_bpl then v_teams[i] end, v_teams[i]);
    end loop;
  end loop;
  update public.lottery_sessions set status = 'running', seed = v_seed, seed_hash = encode(sha256(convert_to(v_seed, 'UTF8')), 'hex'), pool_size = n, unassigned = v_left, started_at = now(),
    teams_json = (select jsonb_agg(jsonb_build_object('team_id', v_teams[i], 'before', v_size[i], 'quota', v_quota[i], 'cap', v_cap[i]) order by i) from generate_series(1, k) i) where id = p_session returning * into s;
  perform public.lottery_log(p_session, 'started', jsonb_build_object('seed_hash', s.seed_hash, 'pool', n, 'teams', s.teams_json, 'unassigned', v_left), null);
end $$;

create function public.lottery_reveal(p_session uuid, p_count int default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; v jsonb;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'running' then raise exception 'INVALID_STATUS'; end if;
  with next as (select id from public.lottery_assignments where session_id = p_session and revealed_at is null order by draw_no limit greatest(1, least(p_count, 1000))),
  done as (update public.lottery_assignments a set revealed_at = now() from next where a.id = next.id returning a.*)
  select jsonb_agg(jsonb_build_object('id', d.id, 'draw_no', d.draw_no, 'player_id', coalesce(d.bpl_player_id, d.player_id), 'team_id', coalesce(d.bpl_team_id, d.team_id), 'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en), 'role', coalesce(b.playing_role, g.role)) order by d.draw_no)
    into v from done d left join public.bpl_players b on b.id = d.bpl_player_id left join public.tournament_players g on g.id = d.player_id;
  perform public.lottery_log(p_session, 'reveal', jsonb_build_object('draws', (select jsonb_agg(x -> 'draw_no') from jsonb_array_elements(v) x)), null);
  if not exists (select 1 from public.lottery_assignments where session_id = p_session and revealed_at is null) then update public.lottery_sessions set status = 'preview' where id = p_session; end if;
  return jsonb_build_object('revealed', coalesce(v, '[]'), 'finished', not exists (select 1 from public.lottery_assignments where session_id = p_session and revealed_at is null));
end $$;

create function public.lottery_confirm(p_session uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; a record; n int := 0; v_link text;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'preview' then raise exception 'INVALID_STATUS'; end if;
  v_link := case when s.bpl_season_id is not null then '/portal/bpl' else '/portal/tournaments' end;
  perform set_config('app.assign_via', 'lottery', true); perform set_config('app.lottery', p_session::text, true);
  for a in select x.*, coalesce(b.team_id, g.team_id) as now_in, coalesce(b.availability_status, g.status) as state, coalesce(b.member_id, g.member_id) as member, coalesce(t.name, u.name_bn) as team_bn, coalesce(nullif(t.name_en, ''), nullif(u.name_en, ''), t.name, u.name_bn) as team_en
    from public.lottery_assignments x left join public.bpl_players b on b.id = x.bpl_player_id left join public.tournament_players g on g.id = x.player_id left join public.bpl_teams t on t.id = x.bpl_team_id left join public.teams u on u.id = x.team_id where x.session_id = p_session order by x.draw_no loop
    if a.now_in is not null or a.state = 'withdrawn' then raise exception 'LOTTERY_CHANGED'; end if;
    if a.bpl_player_id is not null then update public.bpl_players set team_id = a.bpl_team_id where id = a.bpl_player_id;
    else update public.tournament_players set team_id = a.team_id, status = 'sold' where id = a.player_id; end if;
    perform public.notify_user(m.user_id, 'lottery', 'আপনার দল চূড়ান্ত', 'Your team is decided', 'লটারিতে আপনি ' || a.team_bn || ' দলে সুযোগ পেয়েছেন।', 'The lottery placed you in ' || a.team_en || '.', v_link, true) from public.members m where m.id = a.member and m.user_id is not null;
    n := n + 1;
  end loop;
  perform set_config('app.assign_via', '', true); perform set_config('app.lottery', '', true);
  update public.lottery_sessions set status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid() where id = p_session;
  perform public.notify_user(m.user_id, 'lottery', 'আপনার দলের স্কোয়াড তৈরি', 'Your squad is ready', 'লটারি শেষ। খেলোয়াড় তালিকা দেখুন।', 'The lottery is over. See your players.', '/portal/team', true)
  from (select team_admin_id from public.bpl_teams where season_id = s.bpl_season_id and deleted_at is null union select team_admin_id from public.teams where tournament_id = s.tournament_id) t join public.members m on m.id = t.team_admin_id and m.user_id is not null;
  perform public.lottery_log(p_session, 'confirmed', jsonb_build_object('players', n), null);
  return n;
end $$;

-- An exception to the draw. It is allowed, but never silent.
create function public.lottery_move(p_assignment uuid, p_team uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.lottery_assignments; s public.lottery_sessions; v_room int;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  select * into a from public.lottery_assignments where id = p_assignment and revealed_at is not null for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from public.lottery_sessions where id = a.session_id for update;
  if s.status not in ('running', 'preview', 'confirmed') or coalesce(a.bpl_team_id, a.team_id) = p_team then raise exception 'INVALID_STATUS'; end if;
  select cap - size into v_room from public.lottery_teams(s.bpl_season_id, s.tournament_id) where id = p_team;
  if v_room is null then raise exception 'TEAM_MISMATCH'; end if;
  if s.status <> 'confirmed' then v_room := v_room - (select count(*) from public.lottery_assignments where session_id = s.id and coalesce(bpl_team_id, team_id) = p_team); end if;
  if v_room < 1 then raise exception 'SQUAD_FULL'; end if;
  if s.status = 'confirmed' then
    perform set_config('app.assign_via', 'manual', true);
    if a.bpl_player_id is not null then update public.bpl_players set team_id = p_team where id = a.bpl_player_id; else update public.tournament_players set team_id = p_team where id = a.player_id; end if;
    perform set_config('app.assign_via', '', true);
  end if;
  update public.lottery_assignments set bpl_team_id = case when bpl_team_id is not null then p_team end, team_id = case when team_id is not null then p_team end, changed_reason = trim(p_reason) where id = p_assignment;
  perform public.lottery_log(s.id, 'moved', jsonb_build_object('draw_no', a.draw_no, 'from', coalesce(a.bpl_team_id, a.team_id), 'to', p_team), p_reason);
end $$;

create function public.lottery_reset(p_session uuid, p_reason text, p_phrase text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; a public.lottery_assignments; n int := 0;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  if p_phrase is distinct from 'RESET' then raise exception 'CONFIRM_PHRASE'; end if;
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status = 'reset' then raise exception 'INVALID_STATUS'; end if;
  if s.status = 'confirmed' then
    if exists (select 1 from public.lottery_assignments x join public.deliveries d on x.player_id in (d.striker_id, d.non_striker_id, d.bowler_id, d.fielder_id) where x.session_id = p_session)
      or exists (select 1 from public.lottery_assignments x join public.match_events e on x.player_id in (e.player_id, e.assist_id) where x.session_id = p_session) then raise exception 'PLAYER_HAS_PLAYED'; end if;
    perform set_config('app.assign_via', 'manual', true);
    for a in select * from public.lottery_assignments where session_id = p_session loop
      if a.bpl_player_id is not null then update public.bpl_players set team_id = null where id = a.bpl_player_id and team_id = a.bpl_team_id;
      else update public.tournament_players set team_id = null, status = 'available' where id = a.player_id and team_id = a.team_id; end if;
      n := n + 1;
    end loop;
    perform set_config('app.assign_via', '', true);
  end if;
  update public.lottery_sessions set status = 'reset' where id = p_session;
  perform public.lottery_log(p_session, 'reset', jsonb_build_object('was', s.status, 'released', n), p_reason);
end $$;
