-- ============================================================
-- One read model for BPL and the general tournaments: share links, team admins and captains,
-- squad limits, public sponsors, and the views used by the public pages.
-- ============================================================
insert into public.role_permissions (role_id, permission)
select r.id, g.permission from public.roles r
join (values ('super_admin', 'lottery.manage'), ('match_scorer', 'matches.score')) as g(role_key, permission) on g.role_key = r.key;
update public.roles set description_bn = 'কেবল দায়িত্বপ্রাপ্ত ম্যাচের লাইভ স্কোরিং', description_en = 'Live scoring of assigned matches only' where key = 'match_scorer';

-- ---------- new columns ----------
alter table public.bpl_matches add column public_slug text not null default 'bpl-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) unique;
alter table public.matches add column public_slug text not null default 'match-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) unique;

alter table public.bpl_seasons add column rules_bn text not null default '', add column rules_en text not null default '', add column banner_url text;
alter table public.tournaments add column rules_bn text not null default '', add column rules_en text not null default '', add column banner_url text,
  add column half_minutes int not null default 45 check (half_minutes between 5 and 60),
  add column game_points int not null default 21 check (game_points between 5 and 50),
  add column point_cap int not null default 30 check (point_cap between 5 and 60),
  add column best_of int not null default 3 check (best_of in (1, 3, 5)),
  add column score_by_sets boolean not null default false,
  add column undo_window_minutes int not null default 0 check (undo_window_minutes between 0 and 1440),
  add check (point_cap >= game_points);
alter table public.bpl_settings
  add column auto_end_innings boolean not null default true,
  add column undo_window_minutes int not null default 0 check (undo_window_minutes between 0 and 1440); -- 0 = no limit

alter table public.bpl_teams add column team_admin_id uuid references public.members (id) on delete set null, add column max_squad_size int check (max_squad_size between 1 and 40);
alter table public.teams add column team_admin_id uuid references public.members (id) on delete set null, add column max_squad_size int check (max_squad_size between 1 and 40),
  add column captain_player_id uuid references public.tournament_players (id) on delete set null;

alter table public.sponsors add column on_bpl boolean not null default false, add column on_tournaments boolean not null default false, add column sort_order int not null default 100;
alter table public.gallery_items drop constraint gallery_items_category_check;
alter table public.gallery_items add constraint gallery_items_category_check check (category in ('bpl', 'cricket', 'football', 'badminton', 'event', 'other'));

-- ---------- who is in which team, in what role, and how they got there ----------
create table public.team_roles (
  id uuid primary key default gen_random_uuid(),
  bpl_team_id uuid references public.bpl_teams (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  member_id uuid references public.members (id) on delete set null,
  bpl_player_id uuid references public.bpl_players (id) on delete cascade,
  player_id uuid references public.tournament_players (id) on delete cascade,
  role text not null check (role in ('team_admin', 'captain', 'player')),
  assigned_via text not null default 'manual' check (assigned_via in ('manual', 'lottery', 'auction')),
  lottery_session_id uuid,
  assigned_by uuid references public.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  check (num_nonnulls(bpl_team_id, team_id) = 1),
  check (role = 'team_admin' or num_nonnulls(bpl_player_id, player_id) = 1)
);
-- One active team per player: each player row belongs to one season and one member.
create unique index team_roles_bpl_player_idx on public.team_roles (bpl_player_id) where role = 'player' and ended_at is null;
create unique index team_roles_player_idx on public.team_roles (player_id) where role = 'player' and ended_at is null;
create unique index team_roles_bpl_lead_idx on public.team_roles (bpl_team_id, role) where role <> 'player' and ended_at is null;
create unique index team_roles_lead_idx on public.team_roles (team_id, role) where role <> 'player' and ended_at is null;
create index team_roles_member_idx on public.team_roles (member_id) where ended_at is null;

create function public.sync_team_roles() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end; n jsonb := to_jsonb(new); v_bpl boolean := tg_table_name like 'bpl%';
  v_via text := coalesce(nullif(current_setting('app.assign_via', true), ''), 'manual'); v_by uuid := (select id from public.users where id = auth.uid()); r record;
begin
  if tg_table_name in ('bpl_players', 'tournament_players') then
    if o ->> 'team_id' is not distinct from n ->> 'team_id' then return null; end if;
    update public.team_roles set ended_at = now() where role = 'player' and ended_at is null and case when v_bpl then bpl_player_id else player_id end = new.id;
    if n ->> 'team_id' is not null then
      if not v_bpl and v_via = 'manual' and n ->> 'sold_price' is not null then v_via := 'auction'; end if;
      insert into public.team_roles (bpl_team_id, team_id, bpl_player_id, player_id, member_id, role, assigned_via, lottery_session_id, assigned_by)
      values (case when v_bpl then (n ->> 'team_id')::uuid end, case when not v_bpl then (n ->> 'team_id')::uuid end, case when v_bpl then new.id end, case when not v_bpl then new.id end,
        (n ->> 'member_id')::uuid, 'player', v_via, nullif(current_setting('app.lottery', true), '')::uuid, v_by);
    end if;
    return null;
  end if;
  for r in select * from (values ('team_admin', 'team_admin_id'), ('captain', 'captain_player_id')) x(role, col) loop
    continue when o ->> r.col is not distinct from n ->> r.col;
    update public.team_roles set ended_at = now() where role = r.role and ended_at is null and case when v_bpl then bpl_team_id else team_id end = new.id;
    continue when n ->> r.col is null;
    insert into public.team_roles (bpl_team_id, team_id, bpl_player_id, player_id, member_id, role, assigned_by)
    values (case when v_bpl then new.id end, case when not v_bpl then new.id end, case when v_bpl and r.role = 'captain' then (n ->> r.col)::uuid end, case when not v_bpl and r.role = 'captain' then (n ->> r.col)::uuid end,
      case when r.role = 'team_admin' then (n ->> r.col)::uuid when v_bpl then (select member_id from public.bpl_players where id = (n ->> r.col)::uuid) else (select member_id from public.tournament_players where id = (n ->> r.col)::uuid) end, r.role, v_by);
  end loop;
  return null;
end $$;

insert into public.team_roles (bpl_team_id, bpl_player_id, member_id, role) select team_id, id, member_id, 'player' from public.bpl_players where team_id is not null;
insert into public.team_roles (bpl_team_id, bpl_player_id, member_id, role) select t.id, p.id, p.member_id, 'captain' from public.bpl_teams t join public.bpl_players p on p.id = t.captain_player_id;
insert into public.team_roles (team_id, player_id, member_id, role, assigned_via) select team_id, id, member_id, 'player', case when sold_price is not null then 'auction' else 'manual' end from public.tournament_players where team_id is not null;
create trigger team_roles_sync after insert or update on public.bpl_players for each row execute function public.sync_team_roles();
create trigger team_roles_sync after insert or update on public.bpl_teams for each row execute function public.sync_team_roles();
create trigger team_roles_sync after insert or update on public.tournament_players for each row execute function public.sync_team_roles();
create trigger team_roles_sync after insert or update on public.teams for each row execute function public.sync_team_roles();

-- ---------- squad size: players, plus the team admin when the admin does not play ----------
create function public.bpl_squad_size(p_team uuid, p_without uuid default null, p_member uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.bpl_players where team_id = p_team and id is distinct from p_without)::int
    + (select count(*) from public.bpl_teams t where t.id = p_team and t.team_admin_id is not null and t.team_admin_id is distinct from p_member
        and not exists (select 1 from public.bpl_players p where p.team_id = t.id and p.member_id = t.team_admin_id and p.id is distinct from p_without))::int;
$$;
create function public.squad_size(p_team uuid, p_without uuid default null, p_member uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.tournament_players where team_id = p_team and id is distinct from p_without)::int
    + (select count(*) from public.teams t where t.id = p_team and t.team_admin_id is not null and t.team_admin_id is distinct from p_member
        and not exists (select 1 from public.tournament_players p where p.team_id = t.id and p.member_id = t.team_admin_id and p.id is distinct from p_without))::int;
$$;

create or replace function public.bpl_player_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max int; v_team public.bpl_teams;
begin
  if tg_op = 'INSERT' or new.team_id is distinct from old.team_id then
    if tg_op = 'UPDATE' and exists (select 1 from public.bpl_balls b where old.id in (b.batsman_id, b.non_striker_id, b.bowler_id, b.fielder_id)) then raise exception 'PLAYER_HAS_PLAYED'; end if;
    if tg_op = 'UPDATE' and old.team_id is not null and coalesce(current_setting('app.assign_via', true), '') = ''
      and exists (select 1 from public.team_roles where bpl_player_id = old.id and role = 'player' and ended_at is null and assigned_via = 'lottery') then raise exception 'LOTTERY_REASON'; end if;
    if exists (select 1 from public.bpl_teams where season_id = new.season_id and team_admin_id = new.member_id and deleted_at is null and id is distinct from new.team_id) and new.team_id is not null then raise exception 'ADMIN_OTHER_TEAM'; end if;
    new.is_captain := false;
    if new.team_id is not null then
      select * into v_team from public.bpl_teams where id = new.team_id for update;
      if v_team.deleted_at is not null then raise exception 'TEAM_MISMATCH'; end if;
      select coalesce(v_team.max_squad_size, (settings_json ->> 'squad_max')::int, 15) into v_max from public.bpl_seasons where id = new.season_id;
      if public.bpl_squad_size(new.team_id, new.id, new.member_id) >= v_max then raise exception 'SQUAD_FULL'; end if;
    end if;
  end if;
  if new.team_id is null then new.price := 0; new.jersey_no := null; end if;
  return new;
end $$;

create function public.player_team_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max int; v_team public.teams;
begin
  if tg_op = 'UPDATE' and new.team_id is not distinct from old.team_id then return new; end if;
  if tg_op = 'UPDATE' and old.team_id is not null and coalesce(current_setting('app.assign_via', true), '') = ''
    and exists (select 1 from public.team_roles where player_id = old.id and role = 'player' and ended_at is null and assigned_via = 'lottery') then raise exception 'LOTTERY_REASON'; end if;
  if new.team_id is null then return new; end if;
  if exists (select 1 from public.teams where tournament_id = new.tournament_id and team_admin_id = new.member_id and id <> new.team_id) then raise exception 'ADMIN_OTHER_TEAM'; end if;
  select * into v_team from public.teams where id = new.team_id for update;
  select coalesce(v_team.max_squad_size, squad_max) into v_max from public.tournaments where id = new.tournament_id;
  if public.squad_size(new.team_id, new.id, new.member_id) >= v_max then raise exception 'SQUAD_FULL'; end if;
  return new;
end $$;
create trigger tournament_players_team before insert or update of team_id on public.tournament_players for each row execute function public.player_team_rules();

-- Captain and team admin must belong to the team. An admin who plays is placed in the own squad.
create function public.team_lead_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_bpl boolean := tg_table_name = 'bpl_teams'; v_other boolean; v_size int; v_max int; n jsonb := to_jsonb(new);
begin
  if not v_bpl and n ->> 'captain_player_id' is not null and not exists (select 1 from public.tournament_players where id = (n ->> 'captain_player_id')::uuid and team_id = new.id) then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
  if new.team_admin_id is null or (tg_op = 'UPDATE' and new.team_admin_id is not distinct from old.team_admin_id) then return new; end if;
  if not exists (select 1 from public.members where id = new.team_admin_id and verification_status = 'approved' and is_active) then raise exception 'MEMBER_NOT_APPROVED'; end if;
  if v_bpl then
    v_other := exists (select 1 from public.bpl_teams where season_id = (n ->> 'season_id')::uuid and team_admin_id = new.team_admin_id and id <> new.id and deleted_at is null)
      or exists (select 1 from public.bpl_players where season_id = (n ->> 'season_id')::uuid and member_id = new.team_admin_id and team_id <> new.id);
    v_size := (select count(*) from public.bpl_players where team_id = new.id and member_id <> new.team_admin_id);
    v_max := coalesce(new.max_squad_size, (select (settings_json ->> 'squad_max')::int from public.bpl_seasons where id = (n ->> 'season_id')::uuid), 15);
  else
    v_other := exists (select 1 from public.teams where tournament_id = (n ->> 'tournament_id')::uuid and team_admin_id = new.team_admin_id and id <> new.id)
      or exists (select 1 from public.tournament_players where tournament_id = (n ->> 'tournament_id')::uuid and member_id = new.team_admin_id and team_id <> new.id);
    v_size := (select count(*) from public.tournament_players where team_id = new.id and member_id is distinct from new.team_admin_id);
    v_max := coalesce(new.max_squad_size, (select squad_max from public.tournaments where id = (n ->> 'tournament_id')::uuid));
  end if;
  if v_other then raise exception 'ADMIN_OTHER_TEAM'; end if;
  if v_size >= v_max then raise exception 'SQUAD_FULL'; end if;
  return new;
end $$;
create trigger team_lead_rules before insert or update on public.bpl_teams for each row execute function public.team_lead_rules();
create trigger team_lead_rules before insert or update on public.teams for each row execute function public.team_lead_rules();

create function public.team_admin_joins() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n jsonb := to_jsonb(new);
begin
  if tg_table_name = 'bpl_teams' then update public.bpl_players set team_id = new.id where season_id = (n ->> 'season_id')::uuid and member_id = new.team_admin_id and team_id is null and availability_status <> 'withdrawn';
  else update public.tournament_players set team_id = new.id, status = 'sold' where tournament_id = (n ->> 'tournament_id')::uuid and member_id = new.team_admin_id and team_id is null and status in ('registered', 'available', 'unsold'); end if;
  return null;
end $$;
create trigger team_admin_joins after insert or update of team_admin_id on public.bpl_teams for each row when (new.team_admin_id is not null) execute function public.team_admin_joins();
create trigger team_admin_joins after insert or update of team_admin_id on public.teams for each row when (new.team_admin_id is not null) execute function public.team_admin_joins();

-- A captain who leaves the team is no longer its captain.
create function public.captain_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.teams set captain_player_id = null where id = old.team_id and captain_player_id = old.id; return null; end $$;
create trigger captain_leaves after update of team_id on public.tournament_players for each row when (old.team_id is not null and old.team_id is distinct from new.team_id) execute function public.captain_leaves();

-- ---------- manual player records ----------
create function public.bpl_add_player(p_season uuid, p_member uuid, p_role text, p_team uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_app uuid; v_player uuid;
begin
  perform public.require_permission('bpl.manage');
  begin
    insert into public.bpl_applications (member_id, season_id, playing_role, photo_url) select p_member, p_season, p_role, photo_url from public.members where id = p_member returning id into v_app;
  exception when unique_violation then raise exception 'ALREADY_APPLIED' using errcode = '23505'; end;
  if v_app is null then raise exception 'NOT_FOUND'; end if;
  perform public.bpl_review_applications(array[v_app], true);
  select id into v_player from public.bpl_players where application_id = v_app;
  if p_team is not null then update public.bpl_players set team_id = p_team where id = v_player; end if;
  return v_player;
end $$;

-- A player with match history is kept and marked as withdrawn, otherwise the record is removed and the member can apply again.
create function public.bpl_remove_player(p_player uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.bpl_players;
begin
  perform public.require_permission('bpl.manage'); perform public.bpl_need_reason(p_reason);
  select * into p from public.bpl_players where id = p_player for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.bpl_balls where p.id in (batsman_id, non_striker_id, bowler_id, fielder_id, dismissed_id)) or exists (select 1 from public.bpl_matches where mom_player_id = p.id) or exists (select 1 from public.bpl_awards where player_id = p.id) then
    update public.bpl_players set availability_status = 'withdrawn' where id = p.id;
    perform public.bpl_log('player_withdrawn', p.season_id, null, null, to_jsonb(p), null, p_reason); return 'withdrawn';
  end if;
  perform set_config('app.assign_via', 'manual', true);
  update public.bpl_players set team_id = null where id = p.id;
  perform set_config('app.assign_via', '', true);
  delete from public.bpl_players where id = p.id; delete from public.bpl_applications where id = p.application_id;
  perform public.bpl_log('player_deleted', p.season_id, null, null, to_jsonb(p), null, p_reason); return 'deleted';
end $$;

-- ---------- team admins propose, tournament staff decide ----------
create table public.team_change_requests (
  id uuid primary key default gen_random_uuid(),
  bpl_team_id uuid references public.bpl_teams (id) on delete cascade, team_id uuid references public.teams (id) on delete cascade,
  changes jsonb not null default '{}', note text not null default '' check (length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid not null references public.users (id) on delete cascade,
  reviewed_by uuid references public.users (id) on delete set null, reviewed_at timestamptz, review_note text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(bpl_team_id, team_id) = 1)
);
create unique index team_change_one_pending on public.team_change_requests (coalesce(bpl_team_id, team_id)) where status = 'pending';

create function public.propose_team_change(p_scope text, p_team uuid, p jsonb, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := public.my_member_id(); v_ok boolean; v_id uuid; v_changes jsonb; v_name text;
begin
  if p_scope = 'bpl' then select true, name into v_ok, v_name from public.bpl_teams where id = p_team and team_admin_id = v_member and deleted_at is null;
  else select true, name_bn into v_ok, v_name from public.teams where id = p_team and team_admin_id = v_member; end if;
  if v_member is null or v_ok is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_changes := jsonb_strip_nulls(jsonb_build_object('captain_player_id', nullif(p ->> 'captain_player_id', ''), 'short_name', nullif(trim(p ->> 'short_name'), ''), 'color', nullif(p ->> 'color', '')));
  if v_changes = '{}' and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'NOTHING_TO_CHANGE'; end if;
  if length(v_changes ->> 'short_name') > 5 or (v_changes ? 'color' and v_changes ->> 'color' !~ '^#[0-9a-fA-F]{6}$') then raise exception 'INVALID_INPUT'; end if;
  begin
    insert into public.team_change_requests (bpl_team_id, team_id, changes, note, requested_by) values (case when p_scope = 'bpl' then p_team end, case when p_scope <> 'bpl' then p_team end, v_changes, trim(coalesce(p_note, '')), auth.uid()) returning id into v_id;
  exception when unique_violation then raise exception 'REQUEST_PENDING'; end;
  perform public.notify_user(x.user_id, 'team', 'দলের পরিবর্তনের প্রস্তাব', 'Team change proposed', v_name || ' দলের অ্যাডমিন একটি পরিবর্তন প্রস্তাব করেছেন।', 'The team admin of ' || v_name || ' proposed a change.', '/admin/team-requests')
  from (select distinct ur.user_id from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission = case when p_scope = 'bpl' then 'bpl.manage' else 'tournaments.manage' end) x;
  return v_id;
end $$;

create function public.review_team_change(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.team_change_requests;
begin
  select * into r from public.team_change_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
  perform public.require_permission(case when r.bpl_team_id is not null then 'bpl.manage' else 'tournaments.manage' end);
  if not p_approve then perform public.bpl_need_reason(p_note); end if;
  if p_approve and r.bpl_team_id is not null then
    update public.bpl_teams set captain_player_id = coalesce((r.changes ->> 'captain_player_id')::uuid, captain_player_id), short_name = coalesce(r.changes ->> 'short_name', short_name), color = coalesce(r.changes ->> 'color', color) where id = r.bpl_team_id;
  elsif p_approve then
    update public.teams set captain_player_id = coalesce((r.changes ->> 'captain_player_id')::uuid, captain_player_id), short_name = coalesce(r.changes ->> 'short_name', short_name), color = coalesce(r.changes ->> 'color', color) where id = r.team_id;
  end if;
  update public.team_change_requests set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), '') where id = p_id;
  perform public.notify_user(r.requested_by, 'team', case when p_approve then 'প্রস্তাব অনুমোদিত' else 'প্রস্তাব অনুমোদিত হয়নি' end, case when p_approve then 'Proposal approved' else 'Proposal not approved' end,
    coalesce(nullif(trim(p_note), ''), 'আপনার দলের তথ্য হালনাগাদ হয়েছে।'), coalesce(nullif(trim(p_note), ''), 'Your team was updated.'), '/portal/team');
end $$;

-- ---------- public sponsors: contact names, phones and payments stay private ----------
create view public.public_sponsors as select id, name, logo_url, website, on_bpl, on_tournaments, sort_order from public.sponsors where is_active and (on_bpl or on_tournaments);

-- The name on the Team Admin badge. Nothing else about the member is public.
create view public.public_team_admins as
select t.id as team_id, m.full_name_bn as name_bn, m.full_name_en as name_en from public.bpl_teams t join public.members m on m.id = t.team_admin_id where t.deleted_at is null
union all select t.id, m.full_name_bn, m.full_name_en from public.teams t join public.members m on m.id = t.team_admin_id;

-- ---------- shared views ----------
create view public.competitions with (security_invoker = on) as
select 'bpl'::text as type, s.id, s.name as name_bn, s.name_en, s.year, 'cricket'::text as sport_key, 'cricket'::text as engine,
  case when s.archived_at is not null then 'completed' when s.is_active then 'ongoing' else 'draft' end as status,
  ((s.settings_json ->> 'registration_deadline')::date + 1)::timestamp at time zone 'Asia/Dhaka' as application_deadline, coalesce((s.settings_json ->> 'registration_open')::boolean, false) as applications_open, s.banner_url, s.rules_bn, s.rules_en
from public.bpl_seasons s
union all
select case when sp.engine in ('football', 'badminton') then sp.engine else 'other' end, t.id, t.name_bn, t.name_en, t.year, t.sport_key, sp.engine, t.status, t.registration_deadline, t.status = 'registration', t.banner_url, t.rules_bn, t.rules_en
from public.tournaments t join public.sports sp on sp.key = t.sport_key;

drop view public.bpl_scorer_matches; drop view public.bpl_match_list;
create view public.bpl_match_list with (security_invoker = on) as
select m.*, t.season_id, t.name as tournament_name, t.name_en as tournament_name_en, t.format, t.overs_per_match,
  a.name as a_name, a.name_en as a_name_en, a.short_name as a_short, a.color as a_color, a.logo_url as a_logo,
  b.name as b_name, b.name_en as b_name_en, b.short_name as b_short, b.color as b_color, b.logo_url as b_logo,
  p.name_bn as mom_bn, p.name_en as mom_en,
  (select jsonb_agg(jsonb_build_object('team_id', i.batting_team_id, 'runs', i.total_runs, 'wickets', i.wickets, 'balls', i.legal_balls, 'target', i.target, 'overs', i.overs_limit, 'closed', i.is_closed) order by i.number) from public.bpl_innings i where i.match_id = m.id) as innings
from public.bpl_matches m join public.bpl_tournaments t on t.id = m.tournament_id
left join public.bpl_teams a on a.id = m.team_a_id left join public.bpl_teams b on b.id = m.team_b_id left join public.bpl_players p on p.id = m.mom_player_id;
create view public.bpl_scorer_matches with (security_invoker = on) as
select m.*, s.user_id as scorer_user_id, s.permission_level from public.bpl_scorers s join public.bpl_match_list m on m.id = any (s.match_ids) where s.is_active;

-- "select t.*" in a view is fixed when the view is made, so both are made again to show the new columns.
drop view public.tournament_list; drop view public.team_summary;
create view public.team_summary with (security_invoker = on) as
select t.*, coalesce(s.spent, 0)::int as spent, (t.purse - coalesce(s.spent, 0))::int as remaining, coalesce(s.squad, 0)::int as squad_count
from public.teams t left join lateral (
  select sum(coalesce(p.sold_price, 0)) as spent, count(*) as squad from public.tournament_players p where p.team_id = t.id
) s on true;
create view public.tournament_list with (security_invoker = on) as
select t.*, s.name_bn as sport_bn, s.name_en as sport_en, s.engine, v.name_bn as venue_bn, v.name_en as venue_en,
  c.name_bn as champion_bn, c.name_en as champion_en, r.name_bn as runner_bn, r.name_en as runner_en, bp.name_bn as best_bn, bp.name_en as best_en,
  (select count(*) from public.teams x where x.tournament_id = t.id)::int as team_count,
  (select count(*) from public.matches x where x.tournament_id = t.id)::int as match_count,
  (select count(*) from public.tournament_players x where x.tournament_id = t.id and x.status <> 'withdrawn')::int as player_count
from public.tournaments t join public.sports s on s.key = t.sport_key
left join public.venues v on v.id = t.venue_id left join public.teams c on c.id = t.champion_team_id
left join public.teams r on r.id = t.runner_up_team_id left join public.tournament_players bp on bp.id = t.best_player_id;
grant select on public.team_summary, public.tournament_list to anon, authenticated;
