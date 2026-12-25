-- ============================================================
-- Balanced category lottery, part 2: paused draws, the category-balanced draw itself,
-- idempotent reveals, manual overrides, public reads and a realtime broadcast.
-- Status flow: draft -> running <-> paused -> preview (all revealed) -> confirmed | reset.
-- ============================================================

-- ---------- sessions ----------
alter table public.lottery_sessions
  add column min_per_category int not null default 1 check (min_per_category between 1 and 5),
  add column public_visible boolean not null default false,
  add column config_json jsonb not null default '{}',
  add column last_reveal_key text,
  add column last_reveal jsonb;
alter table public.lottery_sessions drop constraint lottery_sessions_status_check;
alter table public.lottery_sessions add constraint lottery_sessions_status_check
  check (status in ('draft', 'running', 'paused', 'preview', 'confirmed', 'reset'));
drop index if exists public.lottery_one_open;
create unique index lottery_one_open on public.lottery_sessions (coalesce(bpl_season_id, tournament_id))
  where status in ('draft', 'running', 'paused', 'preview');

-- ---------- assignments ----------
alter table public.lottery_assignments
  add column category_code text check (category_code is null or char_length(category_code) <= 6),
  add column is_active boolean not null default true;
update public.lottery_assignments a set is_active = (s.status <> 'reset') from public.lottery_sessions s where s.id = a.session_id;
-- One player can hold only one active draw at a time: the same player never lands in two teams.
create unique index lottery_assignments_one_active on public.lottery_assignments (coalesce(bpl_player_id, player_id)) where is_active;

-- ---------- the draw itself: every category guaranteed, the rest to the smallest squads ----------
drop function if exists public.lottery_view(uuid, uuid);
drop function if exists public.lottery_reveal(uuid, int);

create or replace function public.lottery_start(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.lottery_sessions;
  v_seed text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
  v_pool uuid[]; v_teams uuid[]; v_size int[]; v_cap int[]; v_quota int[];
  n int; k int; v_left int; v_best int; v_no int := 0; v_round int; v_bpl boolean;
  v_cat_ids uuid[]; v_cat_codes text[]; v_ncat int := 0; v_min int := 1;
  v_cplayers uuid[]; v_tidx int[]; v_torder int[]; v_queues jsonb := '[]'::jsonb;
  v_taken int[]; v_at int; v_ci int; v_t int; v_m int; v_cat_count int; v_offenders int; v_maxq int := 0; v_elem jsonb;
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

  -- Categories apply to BPL seasons that define them; other lotteries draw exactly as before.
  if v_bpl then
    select array_agg(c.id order by c.priority_order, c.code), array_agg(c.code order by c.priority_order, c.code)
      into v_cat_ids, v_cat_codes from public.bpl_categories c where c.season_id = s.bpl_season_id and c.is_active;
    v_ncat := coalesce(cardinality(v_cat_ids), 0);
  end if;
  if v_ncat > 0 then
    v_min := least(5, greatest(1, s.min_per_category));
    select count(*) into v_offenders from public.bpl_players p
      where p.id = any(v_pool) and (p.category_id is null or not (p.category_id = any(v_cat_ids)));
    if v_offenders > 0 then raise exception 'CATEGORY_MISSING'; end if;
    for v_ci in 1..v_ncat loop
      select count(*) into v_cat_count from public.bpl_players p where p.id = any(v_pool) and p.category_id = v_cat_ids[v_ci];
      if v_cat_count < k * v_min then raise exception 'CATEGORY_TOO_FEW'; end if;
    end loop;
  end if;

  -- Quotas: an equal share for everyone, the remainder one by one to the smallest squad, never past a cap.
  v_pool := public.lottery_shuffle(v_pool, v_seed, 0); v_teams := public.lottery_shuffle(v_teams, v_seed, 1000000);
  select array_agg(t.size order by x.n), array_agg(t.cap order by x.n) into v_size, v_cap
    from unnest(v_teams) with ordinality x(id, n) join public.lottery_teams(s.bpl_season_id, s.tournament_id) t on t.id = x.id;
  v_left := n;
  for i in 1..k loop v_quota[i] := greatest(0, least(n / k, v_cap[i] - v_size[i])); v_left := v_left - v_quota[i]; end loop;
  while v_left > 0 loop
    v_best := null;
    for i in 1..k loop if v_size[i] + v_quota[i] < v_cap[i] and (v_best is null or v_size[i] + v_quota[i] < v_size[v_best] + v_quota[v_best]) then v_best := i; end if; end loop;
    exit when v_best is null;
    v_quota[v_best] := v_quota[v_best] + 1; v_left := v_left - 1;
  end loop;
  if v_left = n then raise exception 'SQUAD_FULL'; end if;

  if v_ncat > 0 then
    -- Every team must have room for its minimum from every category.
    for i in 1..k loop
      if v_cap[i] - v_size[i] < v_ncat * v_min or v_quota[i] < v_ncat * v_min then raise exception 'SQUAD_TOO_SMALL'; end if;
      v_taken[i] := 0;
    end loop;
    -- One empty queue per team, in team order.
    v_queues := (select jsonb_agg('[]'::jsonb) from generate_series(1, k));
    select array_agg(x order by x) into v_tidx from generate_series(1, k) x;

    -- Phase 1: the guaranteed minimum from every category, teams in a random order.
    for v_ci in 1..v_ncat loop
      select array_agg(p.id order by p.id) into v_cplayers from public.bpl_players p where p.id = any(v_pool) and p.category_id = v_cat_ids[v_ci];
      v_cplayers := public.lottery_shuffle(v_cplayers, v_seed, 500000 + v_ci * 10000);
      v_torder := public.lottery_shuffle(v_tidx, v_seed, 550000 + v_ci * 10000);
      v_at := 1;
      for v_m in 1..k loop
        v_t := v_torder[v_m];
        for i in 1..v_min loop
          exit when v_at > cardinality(v_cplayers);
          v_queues := jsonb_set(v_queues, ARRAY[(v_t - 1)::text], v_queues -> (v_t - 1) || jsonb_build_array(jsonb_build_object('p', v_cplayers[v_at], 'c', v_cat_codes[v_ci])));
          v_taken[v_t] := v_taken[v_t] + 1; v_at := v_at + 1;
        end loop;
      end loop;
    end loop;

    -- Phase 2: the rest of each category, A to Z, to the teams with the fewest players so far.
    for v_ci in 1..v_ncat loop
      select array_agg(p.id order by p.id) into v_cplayers from public.bpl_players p where p.id = any(v_pool) and p.category_id = v_cat_ids[v_ci];
      v_cplayers := public.lottery_shuffle(v_cplayers, v_seed, 500000 + v_ci * 10000);
      v_torder := public.lottery_shuffle(v_tidx, v_seed, 550000 + v_ci * 10000);
      v_at := k * v_min + 1;
      while v_at <= cardinality(v_cplayers) loop
        v_best := null;
        for v_m in 1..k loop
          v_t := v_torder[v_m];
          if v_taken[v_t] < v_quota[v_t] and (v_best is null or v_taken[v_t] < v_taken[v_best]) then v_best := v_t; end if;
        end loop;
        exit when v_best is null;
        v_queues := jsonb_set(v_queues, ARRAY[(v_best - 1)::text], v_queues -> (v_best - 1) || jsonb_build_array(jsonb_build_object('p', v_cplayers[v_at], 'c', v_cat_codes[v_ci])));
        v_taken[v_best] := v_taken[v_best] + 1; v_at := v_at + 1;
      end loop;
    end loop;

    -- Reveal order: round by round, every team offers its next player (categories in order inside each queue).
    v_torder := public.lottery_shuffle(v_tidx, v_seed, 700000);
    for i in 1..k loop v_maxq := greatest(v_maxq, jsonb_array_length(v_queues -> (i - 1))); end loop;
    for v_round in 1..v_maxq loop
      for v_m in 1..k loop
        v_t := v_torder[v_m];
        v_elem := v_queues -> (v_t - 1) -> (v_round - 1);
        if v_elem is not null then
          v_no := v_no + 1;
          insert into public.lottery_assignments (session_id, draw_no, bpl_player_id, player_id, bpl_team_id, team_id, first_team_id, category_code, is_active)
          values (p_session, v_no, case when v_bpl then (v_elem ->> 'p')::uuid end, case when not v_bpl then (v_elem ->> 'p')::uuid end,
                  case when v_bpl then v_teams[v_t] end, case when not v_bpl then v_teams[v_t] end, v_teams[v_t], v_elem ->> 'c', true);
        end if;
      end loop;
    end loop;
  else
    -- No categories: the shuffled pool is dealt round by round, as always.
    for v_round in 1..(select max(q) from unnest(v_quota) q) loop
      for i in 1..k loop
        continue when v_quota[i] < v_round;
        v_no := v_no + 1;
        insert into public.lottery_assignments (session_id, draw_no, bpl_player_id, player_id, bpl_team_id, team_id, first_team_id, is_active)
        values (p_session, v_no, case when v_bpl then v_pool[v_no] end, case when not v_bpl then v_pool[v_no] end,
                case when v_bpl then v_teams[i] end, case when not v_bpl then v_teams[i] end, v_teams[i], true);
      end loop;
    end loop;
  end if;
  v_left := n - v_no;

  update public.lottery_sessions set
    status = 'running', public_visible = true,
    min_per_category = case when v_ncat > 0 then v_min else min_per_category end,
    seed = v_seed, seed_hash = encode(sha256(convert_to(v_seed, 'UTF8')), 'hex'),
    pool_size = n, unassigned = v_left, started_at = now(), last_reveal_key = null, last_reveal = null,
    config_json = jsonb_build_object(
      'min_per_category', v_min,
      'categories', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label) order by c.priority_order, c.code)
        from public.bpl_categories c where c.season_id = s.bpl_season_id and c.is_active), '[]'::jsonb),
      'pool', to_jsonb(v_pool)),
    teams_json = (select jsonb_agg(jsonb_build_object('team_id', v_teams[i], 'before', v_size[i], 'quota', v_quota[i], 'cap', v_cap[i]) order by i) from generate_series(1, k) i)
  where id = p_session returning * into s;
  perform public.lottery_log(p_session, 'started', jsonb_build_object('seed_hash', s.seed_hash, 'pool', n, 'min_per_category', v_min, 'categories', v_ncat, 'teams', s.teams_json, 'unassigned', v_left), null);
end $$;

-- The reveal asks for one name at a time; the key makes a repeated request a no-op, not a second draw.
create or replace function public.lottery_reveal(p_session uuid, p_count int default 1, p_key text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; v jsonb; v_result jsonb;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_key is not null and s.last_reveal_key = p_key and s.last_reveal is not null then return s.last_reveal; end if;
  if s.status <> 'running' then raise exception 'INVALID_STATUS'; end if;
  with next as (select id from public.lottery_assignments where session_id = p_session and revealed_at is null order by draw_no limit greatest(1, least(p_count, 1000))),
  done as (update public.lottery_assignments a set revealed_at = now() from next where a.id = next.id returning a.*)
  select jsonb_agg(jsonb_build_object('id', d.id, 'draw_no', d.draw_no, 'player_id', coalesce(d.bpl_player_id, d.player_id), 'team_id', coalesce(d.bpl_team_id, d.team_id),
      'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en), 'role', coalesce(b.playing_role, g.role),
      'category', d.category_code, 'photo', ba.photo_url) order by d.draw_no)
    into v from done d left join public.bpl_players b on b.id = d.bpl_player_id left join public.bpl_applications ba on ba.id = b.application_id left join public.tournament_players g on g.id = d.player_id;
  v_result := jsonb_build_object('revealed', coalesce(v, '[]'), 'finished', not exists (select 1 from public.lottery_assignments where session_id = p_session and revealed_at is null));
  update public.lottery_sessions set last_reveal_key = p_key, last_reveal = v_result where id = p_session;
  perform public.lottery_log(p_session, 'reveal', jsonb_build_object('draws', (select jsonb_agg(x -> 'draw_no') from jsonb_array_elements(v_result -> 'revealed') x)), null);
  if (v_result ->> 'finished')::boolean then
    -- The show is over: the public section disappears at once, the admins check the result next.
    update public.lottery_sessions set status = 'preview', public_visible = false where id = p_session;
  end if;
  return v_result;
end $$;

-- ---------- pause and resume: every admin sees the same state ----------
create or replace function public.lottery_pause(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'running' then raise exception 'INVALID_STATUS'; end if;
  update public.lottery_sessions set status = 'paused' where id = p_session;
  perform public.lottery_log(p_session, 'paused', '{}'::jsonb, null);
end $$;

create or replace function public.lottery_resume(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions;
begin
  perform public.require_permission('lottery.manage');
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'paused' then raise exception 'INVALID_STATUS'; end if;
  update public.lottery_sessions set status = 'running' where id = p_session;
  perform public.lottery_log(p_session, 'resumed', '{}'::jsonb, null);
end $$;

-- ---------- the room: watchable by any bpl.view admin, controlling stays with lottery.manage ----------
create or replace function public.lottery_view(p_season uuid, p_tournament uuid, p_session uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.lottery_sessions; v_deadline timestamptz := public.lottery_deadline(p_season, p_tournament); v_pool uuid[];
begin
  if not (public.has_permission('lottery.manage') or public.has_permission('bpl.view')) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_pool := public.lottery_pool(p_season, p_tournament);
  if p_session is not null then
    select * into s from public.lottery_sessions where id = p_session;
    if not found then raise exception 'NOT_FOUND'; end if;
  else
    select * into s from public.lottery_sessions where coalesce(bpl_season_id, tournament_id) = coalesce(p_season, p_tournament) and status <> 'reset' order by created_at desc limit 1;
  end if;
  return jsonb_build_object(
    'teams', (select coalesce(jsonb_agg(to_jsonb(t) order by t.name_bn), '[]') from public.lottery_teams(p_season, p_tournament) t),
    'pool', coalesce(cardinality(v_pool), 0), 'deadline', v_deadline, 'deadline_passed', coalesce(v_deadline <= now(), false),
    'categories', case when p_season is not null then (select coalesce(jsonb_agg(to_jsonb(c) order by c.priority_order, c.code), '[]') from public.bpl_categories c where c.season_id = p_season) else '[]'::jsonb end,
    'pool_by_cat', case when p_season is not null then (
      select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'n', coalesce(cnt.n, 0)) order by c.priority_order, c.code), '[]')
      from public.bpl_categories c left join (
        select p2.category_id, count(*)::int as n from public.bpl_players p2
        where p2.season_id = p_season and p2.id = any(v_pool) and p2.category_id is not null group by p2.category_id
      ) cnt on cnt.category_id = c.id where c.season_id = p_season and c.is_active) else '[]'::jsonb end,
    'offenders', case when p_season is not null and exists (select 1 from public.bpl_categories c where c.season_id = p_season and c.is_active) then (
      select coalesce(jsonb_agg(p.name_bn order by p.name_bn), '[]') from public.bpl_players p
      where p.id = any(v_pool) and (p.category_id is null or not exists (select 1 from public.bpl_categories c2 where c2.id = p.category_id and c2.is_active and c2.season_id = p_season))) else '[]'::jsonb end,
    'pool_players', case when p_season is not null then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name_bn', p.name_bn, 'name_en', p.name_en, 'role', p.playing_role,
        'category', c.code, 'availability', p.availability_status, 'experience', left(ba.experience, 120)) order by p.name_bn), '[]')
      from public.bpl_players p left join public.bpl_applications ba on ba.id = p.application_id left join public.bpl_categories c on c.id = p.category_id
      where p.id = any(v_pool)) else '[]'::jsonb end,
    'all_players', case when p_season is not null then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name_bn', p.name_bn, 'name_en', p.name_en, 'role', p.playing_role,
        'category', c.code, 'in_team', p.team_id is not null, 'availability', p.availability_status, 'experience', left(ba.experience, 120)) order by p.name_bn), '[]')
      from public.bpl_players p left join public.bpl_applications ba on ba.id = p.application_id left join public.bpl_categories c on c.id = p.category_id
      where p.season_id = p_season) else '[]'::jsonb end,
    'session', case when s.id is not null then to_jsonb(s) - 'seed' - 'last_reveal' - 'last_reveal_key' || jsonb_build_object(
        'seed', case when s.status = 'confirmed' then s.seed end,
        'revealed', (select count(*) from public.lottery_assignments where session_id = s.id and revealed_at is not null),
        'total', (select count(*) from public.lottery_assignments where session_id = s.id)) end,
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'draw_no', a.draw_no, 'player_id', coalesce(a.bpl_player_id, a.player_id),
        'team_id', coalesce(a.bpl_team_id, a.team_id), 'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en),
        'role', coalesce(b.playing_role, g.role), 'category', a.category_code, 'photo', ba.photo_url, 'changed_reason', a.changed_reason) order by a.draw_no), '[]')
      from public.lottery_assignments a left join public.bpl_players b on b.id = a.bpl_player_id left join public.bpl_applications ba on ba.id = b.application_id left join public.tournament_players g on g.id = a.player_id
      where a.session_id = s.id and a.revealed_at is not null),
    'history', (select coalesce(jsonb_agg(z order by z.created_at desc), '[]') from (
      select s2.id, s2.status, s2.created_at, s2.started_at, s2.confirmed_at, s2.pool_size, s2.unassigned, s2.seed_hash, s2.min_per_category, u.full_name as confirmed_by_name
      from public.lottery_sessions s2 left join public.users u on u.id = s2.confirmed_by
      where coalesce(s2.bpl_season_id, s2.tournament_id) = coalesce(p_season, p_tournament) and s2.status <> 'reset'
      order by s2.created_at desc limit 20) z),
    'category_log', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select l.action, l.data, l.created_at, u.full_name as by from public.lottery_audit l left join public.users u on u.id = l.actor_id
      where l.session_id is null and l.action like 'category%' and (p_season is null or l.data ->> 'season' = p_season::text)
      order by l.created_at desc limit 20) x),
    'audit', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select l.action, l.reason, l.data, l.created_at, u.full_name as by from public.lottery_audit l
      join public.lottery_sessions z2 on z2.id = l.session_id left join public.users u on u.id = l.actor_id
      where coalesce(z2.bpl_season_id, z2.tournament_id) = coalesce(p_season, p_tournament) and l.action <> 'reveal'
      order by l.created_at desc limit 30) x));
end $$;

create or replace function public.lottery_view_session(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.lottery_sessions;
begin
  if not (public.has_permission('lottery.manage') or public.has_permission('bpl.view')) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into s from public.lottery_sessions where id = p_session;
  if not found then raise exception 'NOT_FOUND'; end if;
  return public.lottery_view(s.bpl_season_id, s.tournament_id, s.id);
end $$;

-- The minimum per category is set on the prepared lottery, by the Super Admin.
create or replace function public.lottery_setup(p_session uuid, p_min int) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions;
begin
  perform public.require_permission('lottery.manage');
  if p_min is null or p_min < 1 or p_min > 5 then raise exception 'INVALID_INPUT'; end if;
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status <> 'draft' then raise exception 'INVALID_STATUS'; end if;
  update public.lottery_sessions set min_per_category = p_min where id = p_session;
  perform public.lottery_log(p_session, 'setup', jsonb_build_object('min_per_category', p_min), null);
end $$;

-- ---------- finishing and undoing ----------
create or replace function public.lottery_confirm(p_session uuid) returns int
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
  update public.lottery_sessions set status = 'confirmed', public_visible = false, confirmed_at = now(), confirmed_by = auth.uid() where id = p_session;
  perform public.notify_user(m.user_id, 'lottery', 'আপনার দলের স্কোয়াড তৈরি', 'Your squad is ready', 'লটারি শেষ। খেলোয়াড় তালিকা দেখুন।', 'The lottery is over. See your players.', '/portal/team', true)
  from (select team_admin_id from public.bpl_teams where season_id = s.bpl_season_id and deleted_at is null union select team_admin_id from public.teams where tournament_id = s.tournament_id) t join public.members m on m.id = t.team_admin_id and m.user_id is not null;
  perform public.lottery_log(p_session, 'confirmed', jsonb_build_object('players', n), null);
  return n;
end $$;

create or replace function public.lottery_move(p_assignment uuid, p_team uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.lottery_assignments; s public.lottery_sessions; v_room int;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  select * into a from public.lottery_assignments where id = p_assignment and revealed_at is not null for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from public.lottery_sessions where id = a.session_id for update;
  if s.status not in ('running', 'paused', 'preview', 'confirmed') or coalesce(a.bpl_team_id, a.team_id) = p_team then raise exception 'INVALID_STATUS'; end if;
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

-- ---------- manual add and remove: never silent ----------
create or replace function public.lottery_add(p_session uuid, p_player uuid, p_team uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lottery_sessions; v_bpl boolean; v_room int; v_no int; v_cat uuid; v_cat_code text; v_found int;
begin
  perform public.require_permission('lottery.manage'); perform public.bpl_need_reason(p_reason);
  select * into s from public.lottery_sessions where id = p_session for update;
  if not found or s.status not in ('running', 'paused', 'preview', 'confirmed') then raise exception 'INVALID_STATUS'; end if;
  v_bpl := s.bpl_season_id is not null;
  if v_bpl then
    select count(*), (array_agg(p.category_id))[1] into v_found, v_cat from public.bpl_players p where p.id = p_player and p.season_id = s.bpl_season_id;
    if v_found = 0 then raise exception 'NOT_FOUND'; end if;
    if exists (select 1 from public.bpl_players p where p.id = p_player and p.team_id is not null) then raise exception 'LOTTERY_CHANGED'; end if;
    if exists (select 1 from public.bpl_categories c where c.season_id = s.bpl_season_id and c.is_active)
       and (v_cat is null or not exists (select 1 from public.bpl_categories c2 where c2.id = v_cat and c2.season_id = s.bpl_season_id and c2.is_active)) then
      raise exception 'CATEGORY_MISSING';
    end if;
    select c.code into v_cat_code from public.bpl_categories c where c.id = v_cat;
  else
    select count(*), null::uuid into v_found, v_cat from public.tournament_players g where g.id = p_player and g.tournament_id = s.tournament_id;
    if v_found = 0 then raise exception 'NOT_FOUND'; end if;
    if exists (select 1 from public.tournament_players g where g.id = p_player and g.team_id is not null) then raise exception 'LOTTERY_CHANGED'; end if;
  end if;
  if exists (select 1 from public.lottery_assignments where is_active and coalesce(bpl_player_id, player_id) = p_player) then raise exception 'ALREADY_DRAWN'; end if;
  select cap - size into v_room from public.lottery_teams(s.bpl_season_id, s.tournament_id) where id = p_team;
  if v_room is null then raise exception 'TEAM_MISMATCH'; end if;
  if s.status <> 'confirmed' then v_room := v_room - (select count(*) from public.lottery_assignments where session_id = s.id and coalesce(bpl_team_id, team_id) = p_team); end if;
  if v_room < 1 then raise exception 'SQUAD_FULL'; end if;
  select coalesce(max(draw_no), 0) + 1 into v_no from public.lottery_assignments where session_id = p_session;
  insert into public.lottery_assignments (session_id, draw_no, bpl_player_id, player_id, bpl_team_id, team_id, first_team_id, revealed_at, category_code, changed_reason, is_active)
  values (p_session, v_no, case when v_bpl then p_player end, case when not v_bpl then p_player end,
          case when v_bpl then p_team end, case when not v_bpl then p_team end, p_team, now(), v_cat_code, trim(p_reason), true);
  if s.status = 'confirmed' then
    perform set_config('app.assign_via', 'manual', true);
    if v_bpl then update public.bpl_players set team_id = p_team where id = p_player;
    else update public.tournament_players set team_id = p_team, status = 'sold' where id = p_player; end if;
    perform set_config('app.assign_via', '', true);
  end if;
  perform public.lottery_log(p_session, 'added', jsonb_build_object('draw_no', v_no, 'player', p_player, 'team', p_team), p_reason);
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

-- A team-order shuffle for the algorithm above (the uuid version stays for the pool).
create or replace function public.lottery_shuffle(p_ids int[], p_seed text, p_from int) returns int[]
language plpgsql immutable set search_path = '' as $$
declare n int := coalesce(cardinality(p_ids), 0); j int; v int;
begin
  for i in reverse n..2 loop j := 1 + public.lottery_number(p_seed, p_from + n - i, i); v := p_ids[i]; p_ids[i] := p_ids[j]; p_ids[j] := v; end loop;
  return p_ids;
end $$;

-- ---------- public reads: exactly enough to follow a live draw, never the secret seed ----------
-- The teams are written out here instead of called: a view may not call a function a visitor cannot run.
create or replace view public.public_lottery_active as
select s.id, s.status, s.started_at, s.seed_hash, s.pool_size, s.unassigned, s.min_per_category,
  case when s.bpl_season_id is not null
    then (select jsonb_build_object('bn', bs.name, 'en', coalesce(nullif(bs.name_en, ''), bs.name)) from public.bpl_seasons bs where bs.id = s.bpl_season_id)
    else (select jsonb_build_object('bn', tn.name_bn, 'en', coalesce(nullif(tn.name_en, ''), tn.name_bn)) from public.tournaments tn where tn.id = s.tournament_id) end as competition,
  case when s.bpl_season_id is not null then (
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_bn', t.name, 'name_en', t.name_en, 'short_name', t.short_name, 'color', t.color, 'logo_url', t.logo_url,
      'size', (select count(*)::int from public.bpl_players p where p.team_id = t.id),
      'cap', coalesce(t.max_squad_size, (select (bs2.settings_json ->> 'squad_max')::int from public.bpl_seasons bs2 where bs2.id = t.season_id), 15)) order by t.name), '[]'::jsonb)
    from public.bpl_teams t where t.season_id = s.bpl_season_id and t.deleted_at is null)
  else (
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_bn', t.name_bn, 'name_en', t.name_en, 'short_name', t.short_name, 'color', t.color, 'logo_url', t.logo_url,
      'size', (select count(*)::int from public.tournament_players p where p.team_id = t.id),
      'cap', coalesce(t.max_squad_size, (select tn2.squad_max from public.tournaments tn2 where tn2.id = t.tournament_id), 15)) order by t.name_bn), '[]'::jsonb)
    from public.teams t where t.tournament_id = s.tournament_id) end as teams,
  (select coalesce(jsonb_agg(jsonb_build_object('draw_no', a.draw_no, 'category', a.category_code, 'at', a.revealed_at,
      'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en),
      'role', coalesce(b.playing_role, g.role), 'photo', ba.photo_url, 'team_id', coalesce(a.bpl_team_id, a.team_id)) order by a.draw_no), '[]'::jsonb)
   from public.lottery_assignments a
   left join public.bpl_players b on b.id = a.bpl_player_id
   left join public.bpl_applications ba on ba.id = b.application_id
   left join public.tournament_players g on g.id = a.player_id
   where a.session_id = s.id and a.revealed_at is not null) as picks
from public.lottery_sessions s
where s.public_visible and s.status in ('running', 'paused');
grant select on public.public_lottery_active to anon, authenticated, service_role;

-- The finished result stays readable for everyone: names, teams and categories, nothing private.
create or replace view public.public_lottery_results as
select s.id, s.status, s.started_at, s.confirmed_at, s.min_per_category, s.pool_size, s.seed_hash, s.unassigned,
  case when s.bpl_season_id is not null
    then (select jsonb_build_object('bn', bs.name, 'en', coalesce(nullif(bs.name_en, ''), bs.name)) from public.bpl_seasons bs where bs.id = s.bpl_season_id)
    else (select jsonb_build_object('bn', tn.name_bn, 'en', coalesce(nullif(tn.name_en, ''), tn.name_bn)) from public.tournaments tn where tn.id = s.tournament_id) end as competition,
  case when s.bpl_season_id is not null then (
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_bn', t.name, 'name_en', t.name_en, 'short_name', t.short_name, 'color', t.color, 'logo_url', t.logo_url,
      'size', (select count(*)::int from public.bpl_players p where p.team_id = t.id),
      'cap', coalesce(t.max_squad_size, (select (bs2.settings_json ->> 'squad_max')::int from public.bpl_seasons bs2 where bs2.id = t.season_id), 15)) order by t.name), '[]'::jsonb)
    from public.bpl_teams t where t.season_id = s.bpl_season_id and t.deleted_at is null)
  else (
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_bn', t.name_bn, 'name_en', t.name_en, 'short_name', t.short_name, 'color', t.color, 'logo_url', t.logo_url,
      'size', (select count(*)::int from public.tournament_players p where p.team_id = t.id),
      'cap', coalesce(t.max_squad_size, (select tn2.squad_max from public.tournaments tn2 where tn2.id = t.tournament_id), 15)) order by t.name_bn), '[]'::jsonb)
    from public.teams t where t.tournament_id = s.tournament_id) end as teams,
  (select coalesce(jsonb_agg(jsonb_build_object('draw_no', a.draw_no, 'category', a.category_code,
      'name_bn', coalesce(b.name_bn, g.name_bn), 'name_en', coalesce(b.name_en, g.name_en),
      'role', coalesce(b.playing_role, g.role), 'photo', ba.photo_url, 'team_id', coalesce(a.bpl_team_id, a.team_id)) order by a.draw_no), '[]'::jsonb)
   from public.lottery_assignments a
   left join public.bpl_players b on b.id = a.bpl_player_id
   left join public.bpl_applications ba on ba.id = b.application_id
   left join public.tournament_players g on g.id = a.player_id
   where a.session_id = s.id) as picks
from public.lottery_sessions s
where s.status = 'confirmed';
grant select on public.public_lottery_results to anon, authenticated, service_role;

-- ---------- realtime: every reveal and every status change reaches the open rooms at once ----------
create or replace function public.lottery_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_session uuid; v_status text;
begin
  if TG_OP = 'DELETE' then
    if TG_TABLE_NAME = 'lottery_sessions' then v_session := old.id; v_status := old.status;
    else v_session := old.session_id; select status into v_status from public.lottery_sessions where id = v_session; end if;
  else
    if TG_TABLE_NAME = 'lottery_sessions' then v_session := new.id; v_status := new.status;
    else v_session := new.session_id; select status into v_status from public.lottery_sessions where id = v_session; end if;
  end if;
  if v_session is not null and (to_regprocedure('realtime.send(jsonb,text,text)') is not null or to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null) then
    perform realtime.send(jsonb_build_object('session', v_session, 'status', v_status, 'table', TG_TABLE_NAME), 'change', 'bpl-lottery');
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;
create or replace trigger lottery_sessions_rt after insert or update or delete on public.lottery_sessions for each row execute function public.lottery_broadcast();
create or replace trigger lottery_assignments_rt after insert or update or delete on public.lottery_assignments for each row execute function public.lottery_broadcast();

-- ---------- grants: nothing new reaches a visitor ----------
revoke execute on function public.lottery_view(uuid, uuid, uuid), public.lottery_view_session(uuid), public.lottery_setup(uuid, int),
  public.lottery_reveal(uuid, int, text), public.lottery_pause(uuid), public.lottery_resume(uuid),
  public.lottery_add(uuid, uuid, uuid, text), public.lottery_remove(uuid, text),
  public.lottery_shuffle(int[], text, int), public.lottery_broadcast() from public, anon, authenticated;
grant execute on function public.lottery_view(uuid, uuid, uuid), public.lottery_view_session(uuid), public.lottery_setup(uuid, int),
  public.lottery_reveal(uuid, int, text), public.lottery_pause(uuid), public.lottery_resume(uuid),
  public.lottery_add(uuid, uuid, uuid, text), public.lottery_remove(uuid, text),
  public.lottery_shuffle(int[], text, int), public.lottery_broadcast() to service_role;
grant execute on function public.lottery_view(uuid, uuid, uuid), public.lottery_view_session(uuid), public.lottery_setup(uuid, int),
  public.lottery_reveal(uuid, int, text), public.lottery_pause(uuid), public.lottery_resume(uuid),
  public.lottery_add(uuid, uuid, uuid, text), public.lottery_remove(uuid, text) to authenticated;
