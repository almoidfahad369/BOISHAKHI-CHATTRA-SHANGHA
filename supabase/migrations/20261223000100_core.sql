-- ============================================================
-- Core: areas, users, roles, members, audit, notifications
-- ============================================================

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  name_bn text not null unique check (length(trim(name_bn)) > 0),
  name_en text not null,
  is_active boolean not null default true,
  is_other boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);
create unique index areas_single_other on public.areas (is_other) where is_other;

insert into public.areas (name_bn, name_en, sort_order, is_other) values
  ('পূর্বধলা', 'Purbadhala', 1, false),
  ('পূর্বধলা বাজার', 'Purbadhala Bazar', 2, false),
  ('গার্লস স্কুল রোড', 'Girls School Road', 3, false),
  ('রাজপাড়া', 'Rajpara', 4, false),
  ('আমতলা', 'Amtala', 5, false),
  ('জামতলা', 'Jamtala', 6, false),
  ('স্টেশন', 'Station', 7, false),
  ('কলেজ রোড', 'College Road', 8, false),
  ('হাসপাতাল এলাকা', 'Hospital Area', 9, false),
  ('অন্যান্য', 'Other', 999, true);

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  mobile text unique check (mobile is null or mobile ~ '^01[3-9][0-9]{8}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.roles (
  id smallint generated always as identity primary key,
  key text not null unique,
  name_bn text not null,
  name_en text not null,
  description_bn text not null default '',
  description_en text not null default ''
);

create table public.role_permissions (
  role_id smallint not null references public.roles (id) on delete cascade,
  permission text not null,
  primary key (role_id, permission)
);

create table public.user_roles (
  user_id uuid not null references public.users (id) on delete cascade,
  role_id smallint not null references public.roles (id) on delete restrict,
  assigned_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_idx on public.user_roles (role_id);

insert into public.roles (key, name_bn, name_en, description_bn, description_en) values
  ('super_admin', 'সুপার অ্যাডমিন', 'Super Admin', 'সম্পূর্ণ নিয়ন্ত্রণ, রোল, এলাকা, অডিট ও ব্যাকআপ', 'Full access, roles, areas, audit and backups'),
  ('executive_admin', 'এক্সিকিউটিভ অ্যাডমিন', 'Executive Admin', 'কমিটি, ক্লাব প্রোফাইল, নোটিশ ও ইভেন্ট', 'Committee, club profile, notices and events'),
  ('sports_admin', 'স্পোর্টস অ্যাডমিন', 'Sports Admin', 'ক্রিকেট, ফুটবল, ব্যাডমিন্টন ও অন্যান্য খেলা', 'Cricket, football, badminton and other sports'),
  ('tournament_admin', 'টুর্নামেন্ট অ্যাডমিন', 'Tournament Admin', 'টুর্নামেন্ট, দল, নিলাম, সূচি ও লাইভ স্কোর', 'Tournaments, teams, auction, fixtures and live scoring'),
  ('finance_admin', 'ফাইন্যান্স অ্যাডমিন', 'Finance Admin', 'চাঁদা, স্পনসর, খরচ ও আর্থিক রিপোর্ট', 'Fees, sponsorships, expenses and reports'),
  ('member_admin', 'মেম্বার অ্যাডমিন', 'Member Admin', 'সদস্য আবেদন যাচাই, অনুমোদন ও এলাকা', 'Membership review, approval and areas'),
  ('content_admin', 'কনটেন্ট অ্যাডমিন', 'Content Admin', 'সংবাদ, গ্যালারি ও ওয়েবসাইট কনটেন্ট', 'News, gallery and website content'),
  ('member', 'সাধারণ সদস্য / খেলোয়াড়', 'General Member / Player', 'সদস্য পোর্টাল', 'Member portal');

insert into public.role_permissions (role_id, permission)
select r.id, p.permission
from public.roles r
join (values
  ('super_admin', array['members.view','members.review','members.approve','areas.manage','roles.manage','audit.view','backup.export','committee.manage','club.manage','notices.manage','events.manage','attendance.manage','feedback.manage','content.manage','sports.manage','tournaments.manage','auction.manage','scoring.manage','finance.manage','reports.view','notifications.view']),
  ('executive_admin', array['members.view','members.approve','committee.manage','club.manage','notices.manage','events.manage','attendance.manage','feedback.manage','reports.view']),
  ('sports_admin', array['members.view','sports.manage','tournaments.manage','scoring.manage','events.manage','attendance.manage']),
  ('tournament_admin', array['tournaments.manage','auction.manage','scoring.manage','sports.manage']),
  ('finance_admin', array['members.view','finance.manage','reports.view']),
  ('member_admin', array['members.view','members.review','members.approve','areas.manage','attendance.manage','notifications.view']),
  ('content_admin', array['content.manage','notices.manage','events.manage'])
) as g(role_key, perms) on g.role_key = r.key
cross join lateral unnest(g.perms) as p(permission);

-- ---------- permission helpers ----------
create function public.has_permission(p_permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.users u on u.id = ur.user_id and u.is_active
    where ur.user_id = auth.uid() and rp.permission = p_permission
  );
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.users u on u.id = ur.user_id and u.is_active
    where ur.user_id = auth.uid() and r.key <> 'member'
  );
$$;

create function public.require_permission(p_permission text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_permission(p_permission) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

create function public.my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id,
    'roles', coalesce((select jsonb_agg(r.key order by r.id) from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = u.id), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(distinct rp.permission) from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id where ur.user_id = u.id), '[]'::jsonb),
    'full_name', u.full_name, 'mobile', u.mobile, 'email', u.email)
  from public.users u where u.id = auth.uid() and u.is_active;
$$;

-- ---------- members ----------
create type public.membership_type as enum ('general', 'player', 'both');
create type public.verification_status as enum ('pending', 'area_verified', 'approved', 'rejected');

create table public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users (id) on delete set null,
  application_no text not null unique,
  full_name_bn text not null check (length(trim(full_name_bn)) >= 2),
  full_name_en text not null check (length(trim(full_name_en)) >= 2),
  father_name text not null default '',
  mother_name text not null default '',
  mobile text not null unique check (mobile ~ '^01[3-9][0-9]{8}$'),
  email text,
  dob date not null check (dob > '1920-01-01'),
  blood_group text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  photo_url text not null,
  nid_or_birth_cert_url text,
  area_id uuid not null references public.areas (id) on delete restrict,
  custom_locality text,
  needs_strict_review boolean not null default false,
  full_address text not null check (length(trim(full_address)) >= 5),
  profession text not null default '',
  membership_type public.membership_type not null default 'general',
  verification_status public.verification_status not null default 'pending',
  verification_note text,
  verified_by uuid references public.users (id) on delete set null,
  verified_at timestamptz,
  rejection_reason text,
  membership_id text unique,
  card_token uuid not null unique default gen_random_uuid(),
  joined_date date,
  approved_by uuid references public.users (id) on delete set null,
  approved_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (verification_status <> 'approved' or (membership_id is not null and joined_date is not null)),
  check (verification_status <> 'rejected' or rejection_reason is not null)
);
create index members_status_idx on public.members (verification_status, created_at desc);
create index members_area_idx on public.members (area_id);

create table public.member_change_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  changes jsonb not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index member_change_one_pending on public.member_change_requests (member_id) where status = 'pending';

-- Gap-free per-year sequences (membership ids, receipts, tracking numbers)
create table public.counters (
  scope text not null,
  year int not null,
  value int not null default 0,
  primary key (scope, year)
);

create function public.next_counter(p_scope text, p_year int) returns int
language sql security definer set search_path = '' as $$
  insert into public.counters as c (scope, year, value) values (p_scope, p_year, 1)
  on conflict (scope, year) do update set value = c.value + 1
  returning value;
$$;

create function public.local_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Dhaka')::date $$;

-- ---------- audit ----------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.users (id) on delete set null,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_table_idx on public.audit_logs (table_name, created_at desc);

create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and o - 'updated_at' = n - 'updated_at' then return new; end if;
  insert into public.audit_logs (user_id, action, table_name, record_id, old_data, new_data)
  values ((select u.id from public.users u where u.id = auth.uid()), lower(tg_op), tg_table_name,
          coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id'), o, n);
  return coalesce(new, old);
end $$;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;

create trigger members_touch before update on public.members for each row execute function public.touch_updated_at();
create trigger members_audit after insert or update or delete on public.members for each row execute function public.audit_row();
create trigger areas_audit after insert or update or delete on public.areas for each row execute function public.audit_row();
create trigger user_roles_audit after insert or update or delete on public.user_roles for each row execute function public.audit_row();
create trigger change_requests_audit after insert or update on public.member_change_requests for each row execute function public.audit_row();

-- ---------- notifications ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null default 'general',
  title_bn text not null,
  title_en text not null,
  body_bn text not null default '',
  body_en text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete set null,
  channel text not null check (channel in ('email', 'sms')),
  recipient text not null,
  subject text not null default '',
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts int not null default 0,
  last_error text,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index outbox_status_idx on public.notification_outbox (status, created_at);

create function public.notify_user(
  p_user uuid, p_kind text, p_title_bn text, p_title_en text, p_body_bn text, p_body_en text,
  p_link text default null, p_external boolean default false, p_dedupe text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare u public.users; v_email text;
begin
  select * into u from public.users where id = p_user;
  if not found then return; end if;
  if p_dedupe is not null and exists (
    select 1 from public.notification_outbox where dedupe_key in (p_dedupe || ':sms', p_dedupe || ':email')
  ) then return; end if;
  insert into public.notifications (user_id, kind, title_bn, title_en, body_bn, body_en, link)
  values (p_user, p_kind, p_title_bn, p_title_en, p_body_bn, p_body_en, p_link);
  if p_external then
    select coalesce(m.email, u.email) into v_email from (select 1) x left join public.members m on m.user_id = p_user;
    if u.mobile is not null then
      insert into public.notification_outbox (user_id, channel, recipient, subject, body, dedupe_key)
      values (p_user, 'sms', u.mobile, p_title_bn, 'বৈশাখী ছাত্র সংঘ: ' || p_body_bn, p_dedupe || ':sms');
    end if;
    if v_email is not null then
      insert into public.notification_outbox (user_id, channel, recipient, subject, body, dedupe_key)
      values (p_user, 'email', v_email, p_title_bn, p_body_bn, p_dedupe || ':email');
    end if;
  end if;
end $$;

-- Claim a batch for delivery so that parallel workers never send twice.
create function public.claim_outbox(p_channels text[], p_limit int default 20) returns setof public.notification_outbox
language sql security definer set search_path = '' as $$
  update public.notification_outbox o set status = 'sending', attempts = o.attempts + 1
  where o.id in (
    select id from public.notification_outbox
    where status = 'queued' and attempts < 5 and channel = any(p_channels)
    order by created_at limit p_limit for update skip locked)
  returning o.*;
$$;

-- ---------- rate limiting (public endpoints) ----------
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);

create function public.hit_rate_limit(p_key text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_seconds) then now() else r.window_start end
  returning hits into v;
  return v <= p_max;
end $$;

-- ---------- auth.users mirror ----------
create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, full_name, email, mobile)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''),
          nullif(new.raw_user_meta_data ->> 'contact_email', ''), nullif(new.raw_user_meta_data ->> 'mobile', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

create function public.protect_last_super_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_super smallint := (select id from public.roles where key = 'super_admin');
begin
  if old.role_id = v_super and not exists (
    select 1 from public.user_roles where role_id = v_super and user_id <> old.user_id
  ) then raise exception 'LAST_SUPER_ADMIN'; end if;
  return old;
end $$;
create trigger user_roles_protect before delete on public.user_roles for each row execute function public.protect_last_super_admin();

-- ============================================================
-- Membership workflow
-- ============================================================

-- Status and identity columns can only move through the workflow functions below.
create function public.guard_member_workflow() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('app.workflow', true), '') <> 'on' and (
    new.verification_status is distinct from old.verification_status
    or new.membership_id is distinct from old.membership_id
    or (new.user_id is distinct from old.user_id and new.user_id is not null)
    or (new.approved_by is distinct from old.approved_by and new.approved_by is not null)
    or new.joined_date is distinct from old.joined_date
    or new.card_token is distinct from old.card_token
  ) then raise exception 'WORKFLOW_ONLY'; end if;
  return new;
end $$;
create trigger members_guard before update on public.members for each row execute function public.guard_member_workflow();

-- Called by the registration server action (service role only).
create function public.submit_membership_application(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.areas; m public.members; v_year int := extract(year from public.local_today());
begin
  select * into a from public.areas where id = (p ->> 'area_id')::uuid;
  if not found or not a.is_active then raise exception 'AREA_INACTIVE'; end if;
  if a.is_other and length(trim(coalesce(p ->> 'custom_locality', ''))) < 2 then raise exception 'LOCALITY_REQUIRED'; end if;
  if exists (select 1 from public.members where mobile = p ->> 'mobile') then raise exception 'MOBILE_EXISTS'; end if;

  insert into public.members (
    user_id, application_no, full_name_bn, full_name_en, father_name, mother_name, mobile, email, dob, blood_group,
    photo_url, nid_or_birth_cert_url, area_id, custom_locality, needs_strict_review, full_address, profession, membership_type)
  values (
    (p ->> 'user_id')::uuid, 'APP-' || v_year || '-' || lpad(public.next_counter('application', v_year)::text, 5, '0'),
    trim(p ->> 'full_name_bn'), trim(p ->> 'full_name_en'), coalesce(p ->> 'father_name', ''), coalesce(p ->> 'mother_name', ''),
    p ->> 'mobile', nullif(p ->> 'email', ''), (p ->> 'dob')::date, nullif(p ->> 'blood_group', ''),
    p ->> 'photo_url', nullif(p ->> 'nid_or_birth_cert_url', ''), a.id,
    case when a.is_other then trim(p ->> 'custom_locality') end, a.is_other,
    trim(p ->> 'full_address'), coalesce(p ->> 'profession', ''), (p ->> 'membership_type')::public.membership_type)
  returning * into m;

  perform public.notify_user(m.user_id, 'membership', 'আবেদন গৃহীত হয়েছে', 'Application received',
    'আপনার সদস্যপদের আবেদন ' || m.application_no || ' জমা হয়েছে। যাচাই শেষে জানানো হবে।',
    'Your application ' || m.application_no || ' was received. You will hear from us after review.', '/portal', true);
  perform public.notify_user(ur.user_id, 'approval', 'নতুন সদস্য আবেদন', 'New membership application',
    m.full_name_bn || ' (' || a.name_bn || ') আবেদন করেছেন।', m.full_name_en || ' (' || a.name_en || ') has applied.', '/admin/approvals')
  from (select distinct ur.user_id from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission = 'members.review') ur;
  return jsonb_build_object('id', m.id, 'application_no', m.application_no, 'strict', m.needs_strict_review);
end $$;

create function public.verify_member_area(p_member uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  perform public.require_permission('members.review');
  select * into m from public.members where id = p_member for update;
  if not found or m.verification_status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
  if m.needs_strict_review and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'STRICT_NOTE_REQUIRED'; end if;
  perform set_config('app.workflow', 'on', true);
  update public.members set verification_status = 'area_verified', verification_note = nullif(trim(p_note), ''),
    verified_by = auth.uid(), verified_at = now(), rejection_reason = null where id = p_member;
  perform set_config('app.workflow', '', true);
  perform public.notify_user(m.user_id, 'membership', 'ঠিকানা যাচাই সম্পন্ন', 'Address verified',
    'আপনার এলাকা যাচাই হয়েছে। এখন কমিটির অনুমোদনের অপেক্ষায়।', 'Your area is verified. Your application now awaits committee approval.', '/portal');
end $$;

create function public.approve_member(p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare m public.members; v_year int := extract(year from public.local_today()); v_id text;
begin
  perform public.require_permission('members.approve');
  select * into m from public.members where id = p_member for update;
  if not found or m.verification_status <> 'area_verified' then raise exception 'INVALID_STATUS'; end if;
  v_id := coalesce(m.membership_id, 'BCS-' || v_year || '-' || lpad(public.next_counter('member', v_year)::text, 4, '0'));
  perform set_config('app.workflow', 'on', true);
  update public.members set verification_status = 'approved', membership_id = v_id,
    joined_date = coalesce(joined_date, public.local_today()), approved_by = auth.uid(), approved_at = now(), rejection_reason = null
  where id = p_member;
  perform set_config('app.workflow', '', true);
  if m.user_id is not null then
    insert into public.user_roles (user_id, role_id, assigned_by)
    select m.user_id, r.id, auth.uid() from public.roles r where r.key = 'member' on conflict do nothing;
  end if;
  perform public.notify_user(m.user_id, 'membership', 'সদস্যপদ অনুমোদিত', 'Membership approved',
    'অভিনন্দন! আপনার সদস্যপদ অনুমোদিত হয়েছে। সদস্য নম্বর ' || v_id || '।',
    'Congratulations! Your membership is approved. Membership ID ' || v_id || '.', '/portal/card', true);
  return v_id;
end $$;

create function public.reject_member(p_member uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  if not (public.has_permission('members.review') or public.has_permission('members.approve')) then
    raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  select * into m from public.members where id = p_member for update;
  if not found or m.verification_status not in ('pending', 'area_verified') then raise exception 'INVALID_STATUS'; end if;
  perform set_config('app.workflow', 'on', true);
  update public.members set verification_status = 'rejected', rejection_reason = trim(p_reason) where id = p_member;
  perform set_config('app.workflow', '', true);
  perform public.notify_user(m.user_id, 'membership', 'আবেদন অনুমোদিত হয়নি', 'Application not approved',
    'আপনার আবেদন অনুমোদিত হয়নি। কারণ: ' || trim(p_reason), 'Your application was not approved. Reason: ' || trim(p_reason), '/portal', true);
end $$;

create function public.resubmit_my_application(p_area uuid, p_locality text, p_address text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.areas; m public.members;
begin
  select * into m from public.members where user_id = auth.uid() for update;
  if not found or m.verification_status <> 'rejected' then raise exception 'INVALID_STATUS'; end if;
  select * into a from public.areas where id = p_area;
  if not found or not a.is_active then raise exception 'AREA_INACTIVE'; end if;
  if a.is_other and length(trim(coalesce(p_locality, ''))) < 2 then raise exception 'LOCALITY_REQUIRED'; end if;
  perform set_config('app.workflow', 'on', true);
  update public.members set verification_status = 'pending', area_id = a.id, needs_strict_review = a.is_other,
    custom_locality = case when a.is_other then trim(p_locality) end, full_address = trim(p_address),
    verified_by = null, verified_at = null, verification_note = null, rejection_reason = null where id = m.id;
  perform set_config('app.workflow', '', true);
end $$;

create function public.application_status(p_application_no text, p_mobile text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('application_no', m.application_no, 'name_bn', m.full_name_bn, 'name_en', m.full_name_en,
    'status', m.verification_status, 'rejection_reason', m.rejection_reason, 'membership_id', m.membership_id, 'created_at', m.created_at)
  from public.members m where m.application_no = upper(trim(p_application_no)) and m.mobile = p_mobile;
$$;

-- QR target: exposes only what a gate volunteer needs to see.
create function public.verify_card(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('membership_id', m.membership_id, 'name_bn', m.full_name_bn, 'name_en', m.full_name_en,
    'photo_url', m.photo_url, 'area_bn', a.name_bn, 'area_en', a.name_en, 'membership_type', m.membership_type,
    'joined_date', m.joined_date, 'valid', m.is_active)
  from public.members m join public.areas a on a.id = m.area_id
  where m.card_token = p_token and m.verification_status = 'approved';
$$;

create function public.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where user_id = auth.uid() and verification_status = 'approved' and is_active;
$$;

-- Name lookup for admin pickers: staff who may not open member files still need to choose a member.
create function public.member_picker() returns table (id uuid, name_bn text, name_en text, membership_id text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.full_name_bn, m.full_name_en, m.membership_id from public.members m
  where public.is_staff() and m.verification_status = 'approved' and m.is_active order by m.membership_id;
$$;

create function public.my_area_id() returns uuid
language sql stable security definer set search_path = '' as $$ select area_id from public.members where user_id = auth.uid(); $$;

create function public.update_my_profile(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_member_id() is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.members set
    father_name = coalesce(p ->> 'father_name', father_name), mother_name = coalesce(p ->> 'mother_name', mother_name),
    profession = coalesce(p ->> 'profession', profession), email = nullif(p ->> 'email', ''),
    blood_group = nullif(p ->> 'blood_group', '')
  where user_id = auth.uid();
end $$;

create function public.request_profile_change(p_changes jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := public.my_member_id(); v jsonb;
begin
  if v_member is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select jsonb_object_agg(key, value) into v from jsonb_each_text(p_changes)
  where key in ('full_name_bn','full_name_en','dob','area_id','custom_locality','full_address','mobile','membership_type');
  if v is null then raise exception 'NOTHING_TO_CHANGE'; end if;
  if v ? 'area_id' and not exists (select 1 from public.areas where id = (v ->> 'area_id')::uuid and is_active) then raise exception 'AREA_INACTIVE'; end if;
  if exists (select 1 from public.member_change_requests where member_id = v_member and status = 'pending') then raise exception 'REQUEST_PENDING'; end if;
  insert into public.member_change_requests (member_id, changes, reason) values (v_member, v, coalesce(p_reason, ''));
end $$;

create function public.review_profile_change(p_request uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.member_change_requests; m public.members; c jsonb; v_other boolean;
begin
  perform public.require_permission('members.review');
  select * into r from public.member_change_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
  c := r.changes;
  select * into m from public.members where id = r.member_id;
  if p_approve then
    select is_other into v_other from public.areas where id = coalesce((c ->> 'area_id')::uuid, m.area_id);
    if c ? 'mobile' then
      if exists (select 1 from public.members where mobile = c ->> 'mobile' and id <> m.id) then raise exception 'MOBILE_EXISTS'; end if;
      update public.users set mobile = c ->> 'mobile' where id = m.user_id;
    end if;
    update public.members set
      full_name_bn = coalesce(c ->> 'full_name_bn', full_name_bn), full_name_en = coalesce(c ->> 'full_name_en', full_name_en),
      dob = coalesce((c ->> 'dob')::date, dob), area_id = coalesce((c ->> 'area_id')::uuid, area_id),
      custom_locality = case when v_other then coalesce(c ->> 'custom_locality', custom_locality) end,
      full_address = coalesce(c ->> 'full_address', full_address), mobile = coalesce(c ->> 'mobile', mobile),
      membership_type = coalesce((c ->> 'membership_type')::public.membership_type, membership_type)
    where id = m.id;
  end if;
  update public.member_change_requests set status = case when p_approve then 'approved' else 'rejected' end,
    review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now() where id = p_request;
  perform public.notify_user(m.user_id, 'membership',
    case when p_approve then 'তথ্য পরিবর্তন অনুমোদিত' else 'তথ্য পরিবর্তন অনুমোদিত হয়নি' end,
    case when p_approve then 'Profile change approved' else 'Profile change declined' end,
    coalesce(p_note, ''), coalesce(p_note, ''), '/portal/profile');
end $$;

-- ============================================================
-- Row level security
-- ============================================================
alter table public.areas enable row level security;
alter table public.users enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.members enable row level security;
alter table public.member_change_requests enable row level security;
alter table public.counters enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.rate_limits enable row level security;

create policy areas_read on public.areas for select using (is_active or (select public.is_staff()) or id = (select public.my_area_id()));
create policy areas_write on public.areas for all to authenticated using ((select public.has_permission('areas.manage'))) with check ((select public.has_permission('areas.manage')));

create policy users_read on public.users for select to authenticated using (id = (select auth.uid()) or (select public.is_staff()));
create policy users_admin_update on public.users for update to authenticated using ((select public.has_permission('roles.manage'))) with check ((select public.has_permission('roles.manage')));

create policy roles_read on public.roles for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using ((select public.is_staff()));
create policy user_roles_read on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or (select public.has_permission('roles.manage')));
create policy user_roles_write on public.user_roles for all to authenticated using ((select public.has_permission('roles.manage'))) with check ((select public.has_permission('roles.manage')));

create policy members_read on public.members for select to authenticated using (user_id = (select auth.uid()) or (select public.has_permission('members.view')));
create policy members_update on public.members for update to authenticated using ((select public.has_permission('members.review'))) with check ((select public.has_permission('members.review')));

create policy change_requests_read on public.member_change_requests for select to authenticated
  using ((select public.has_permission('members.view')) or member_id = (select public.my_member_id()));

create policy audit_read on public.audit_logs for select to authenticated using ((select public.has_permission('audit.view')));

create policy notifications_own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy outbox_read on public.notification_outbox for select to authenticated using ((select public.has_permission('notifications.view')));
