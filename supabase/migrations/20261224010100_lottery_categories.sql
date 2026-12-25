-- ============================================================
-- Balanced category lottery, part 1: player categories, the bpl.view watch permission and realtime.
-- ============================================================
create table public.bpl_categories (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.bpl_seasons (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 6),
  label text not null check (char_length(label) between 1 and 60),
  priority_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (season_id, code)
);
create index bpl_categories_season_idx on public.bpl_categories (season_id, priority_order);

alter table public.bpl_players add column category_id uuid references public.bpl_categories (id) on delete set null;
create index bpl_players_category_idx on public.bpl_players (season_id, category_id);

alter table public.bpl_categories enable row level security;
revoke all on public.bpl_categories from public, anon, authenticated;
grant all on public.bpl_categories to service_role;
-- Read is for the lottery and players screens; every change goes through the functions below.
create policy bpl_categories_read on public.bpl_categories for select to authenticated using (is_staff());
create trigger bpl_categories_audit after insert or update or delete on public.bpl_categories for each row execute function public.audit_row();

-- Every admin may watch a live draw. Only lottery.manage controls it, checked again in the database.
insert into public.role_permissions (role_id, permission)
select r.id, 'bpl.view' from public.roles r
where r.key in ('super_admin', 'bpl_admin', 'executive_admin', 'sports_admin', 'tournament_admin', 'finance_admin', 'member_admin', 'content_admin')
on conflict do nothing;

-- A whole category, or nothing, at once. Codes stay short so badges stay small.
create or replace function public.bpl_category_save(p_season uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int := 0; item jsonb; v_id uuid;
begin
  perform public.require_permission('bpl.manage');
  if p_season is null or jsonb_typeof(p_items) <> 'array' then raise exception 'INVALID_INPUT'; end if;
  delete from public.bpl_categories where season_id = p_season
    and not exists (select 1 from jsonb_array_elements(p_items) i where coalesce(i ->> 'id', '') = bpl_categories.id::text);
  for item in select * from jsonb_array_elements(p_items) loop
    if coalesce(item ->> 'label', '') !~ '^\S' or coalesce(item ->> 'code', '') !~ '^[A-Za-z0-9]{1,6}$' then raise exception 'INVALID_INPUT'; end if;
    v_id := nullif(item ->> 'id', '')::uuid;
    if v_id is not null and not exists (select 1 from public.bpl_categories where id = v_id and season_id = p_season) then raise exception 'NOT_FOUND'; end if;
    begin
      insert into public.bpl_categories (id, season_id, code, label, priority_order, is_active)
      values (coalesce(v_id, gen_random_uuid()), p_season, upper(item ->> 'code'), trim(item ->> 'label'), coalesce((item ->> 'priority_order')::int, v_count), coalesce((item ->> 'is_active')::boolean, true))
      on conflict (id) do update set code = excluded.code, label = excluded.label, priority_order = excluded.priority_order, is_active = excluded.is_active;
    exception when unique_violation then raise exception 'CATEGORY_DUP';
    end;
    v_count := v_count + 1;
  end loop;
  if exists (select 1 from public.bpl_categories where season_id = p_season group by code having count(*) > 1) then raise exception 'CATEGORY_DUP'; end if;
  return v_count;
end $$;

-- Bulk assignment with an audit trail, so a season can be categorised in one sitting.
create or replace function public.bpl_category_assign(p_season uuid, p_player_ids uuid[], p_category_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v_code text; n int := 0;
begin
  perform public.require_permission('bpl.manage');
  if p_category_id is not null then
    select code into v_code from public.bpl_categories where id = p_category_id and season_id = p_season;
    if v_code is null then raise exception 'NOT_FOUND'; end if;
  end if;
  update public.bpl_players set category_id = p_category_id where season_id = p_season and id = any(p_player_ids) and category_id is distinct from p_category_id;
  get diagnostics n = row_count;
  if n > 0 then
    perform public.lottery_log(null, case when p_category_id is null then 'category_cleared' else 'category_assigned' end,
      jsonb_build_object('season', p_season, 'category', v_code, 'players', n), null);
  end if;
  return n;
end $$;

-- Realtime says when the homepage must show or hide the live lottery.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.lottery_sessions; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.lottery_assignments; exception when duplicate_object then null; end;
  end if;
end $$;

revoke execute on function public.bpl_category_save(uuid, jsonb), public.bpl_category_assign(uuid, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.bpl_category_save(uuid, jsonb), public.bpl_category_assign(uuid, uuid[], uuid) to service_role, authenticated;
