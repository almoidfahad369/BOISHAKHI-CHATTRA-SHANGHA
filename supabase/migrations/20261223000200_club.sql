-- ============================================================
-- Club profile, content, committee, events, attendance, feedback, finance
-- ============================================================

create table public.club_profile (
  id smallint primary key default 1 check (id = 1),
  name_bn text not null, name_en text not null,
  motto_bn text not null, motto_en text not null,
  founded_year int not null,
  address_bn text not null, address_en text not null,
  phone text, email text, facebook_url text, youtube_url text,
  history_bn text not null default '', history_en text not null default '',
  mission_bn text not null default '', mission_en text not null default '',
  vision_bn text not null default '', vision_en text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.club_profile (name_bn, name_en, motto_bn, motto_en, founded_year, address_bn, address_en, history_bn, history_en, mission_bn, mission_en, vision_bn, vision_en) values (
  'বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha', 'ঐক্য - ক্রীড়া - শক্তি', 'Unity - Sports - Strength', 2000,
  'বালিকা বিদ্যালয় রোড, পূর্বধলা, নেত্রকোনা', 'Girls School Road, Purbadhala, Netrakona',
  'বৈশাখী ছাত্র সংঘ ২০০০ সালে নেত্রকোনার পূর্বধলায় প্রতিষ্ঠিত একটি স্থানীয় ক্রীড়া সংগঠন। ঐক্য, ক্রীড়া ও শক্তি—এই তিন শব্দ ক্লাবের পরিচয়।',
  'Boishakhi Chhatra Shangha is a local sports club founded in 2000 in Purbadhala, Netrakona. Unity, sports and strength are the three words that define it.',
  'পূর্বধলার তরুণদের নিয়মিত খেলার মাঠে আনা, স্থানীয় প্রতিভাকে সুযোগ দেওয়া এবং সুশৃঙ্খলভাবে টুর্নামেন্ট আয়োজন করা।',
  'Bring young people in Purbadhala to the field regularly, give local talent a stage, and run well-organised tournaments.',
  'এমন একটি ক্লাব গড়া, যেখানে প্রতিটি এলাকার খেলোয়াড় সমান সুযোগ পায় এবং প্রতিটি হিসাব ও ফলাফল সবার কাছে স্বচ্ছ থাকে।',
  'A club where players from every locality get an equal chance, and every account and result stays transparent.');

create table public.timeline_entries (
  id uuid primary key default gen_random_uuid(),
  year int not null check (year between 1950 and 2200),
  title_bn text not null, title_en text not null default '',
  body_bn text not null default '', body_en text not null default '',
  created_at timestamptz not null default now()
);
insert into public.timeline_entries (year, title_bn, title_en, body_bn, body_en) values
  (2000, 'ক্লাব প্রতিষ্ঠা', 'The club is founded', 'বালিকা বিদ্যালয় রোড, পূর্বধলায় বৈশাখী ছাত্র সংঘের যাত্রা শুরু।', 'Boishakhi Chhatra Shangha begins on Girls School Road, Purbadhala.');

create table public.news (
  id uuid primary key default gen_random_uuid(),
  title_bn text not null, title_en text not null default '',
  summary_bn text not null default '', summary_en text not null default '',
  body_bn text not null default '', body_en text not null default '',
  cover_url text,
  is_published boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index news_published_idx on public.news (published_at desc) where is_published;

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  title_bn text not null, title_en text not null default '',
  body_bn text not null default '', body_en text not null default '',
  category text not null default 'general' check (category in ('general', 'meeting', 'tournament', 'fee', 'urgent')),
  audience text not null default 'public' check (audience in ('public', 'members')),
  is_pinned boolean not null default false,
  attachment_url text,
  published_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index notices_published_idx on public.notices (is_pinned desc, published_at desc);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title_bn text not null, title_en text not null default '',
  kind text not null default 'photo' check (kind in ('photo', 'video')),
  category text not null default 'other' check (category in ('cricket', 'football', 'badminton', 'event', 'other')),
  media_url text not null,
  taken_on date not null default public.local_today(),
  created_at timestamptz not null default now()
);
create index gallery_taken_idx on public.gallery_items (taken_on desc);

-- ---------- committee ----------
create table public.committees (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name_bn text not null, name_en text not null,
  kind text not null default 'sub' check (kind in ('executive', 'sub')),
  description_bn text not null default '', description_en text not null default '',
  sort_order int not null default 100
);
insert into public.committees (key, name_bn, name_en, kind, description_bn, description_en, sort_order) values
  ('executive', 'কার্যনির্বাহী কমিটি', 'Executive Committee', 'executive', 'ক্লাব পরিচালনার সর্বোচ্চ কমিটি', 'The governing committee of the club', 1),
  ('cricket', 'ক্রিকেট উপ-কমিটি', 'Cricket Sub-Committee', 'sub', 'ক্রিকেট দল, অনুশীলন ও বাছাই', 'Cricket squads, practice and selection', 2),
  ('football', 'ফুটবল উপ-কমিটি', 'Football Sub-Committee', 'sub', 'ফুটবল দল, অনুশীলন ও বাছাই', 'Football squads, practice and selection', 3),
  ('badminton', 'ব্যাডমিন্টন উপ-কমিটি', 'Badminton Sub-Committee', 'sub', 'ব্যাডমিন্টন কোর্ট ও প্রতিযোগিতা', 'Badminton courts and competitions', 4),
  ('tournament', 'টুর্নামেন্ট ব্যবস্থাপনা উপ-কমিটি', 'Tournament Management', 'sub', 'সূচি, ভেন্যু ও মাঠ ব্যবস্থাপনা', 'Fixtures, venues and ground operations', 5),
  ('officials', 'আম্পায়ার ও রেফারি উপ-কমিটি', 'Umpire & Referee', 'sub', 'ম্যাচ অফিসিয়াল নিয়োগ ও প্রশিক্ষণ', 'Match official appointments and training', 6),
  ('scoring', 'স্কোরিং ও পরিসংখ্যান উপ-কমিটি', 'Scoring & Statistics', 'sub', 'লাইভ স্কোর, রেকর্ড ও পরিসংখ্যান', 'Live scoring, records and statistics', 7);

create table public.committee_positions (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references public.committees (id) on delete cascade,
  title_bn text not null, title_en text not null,
  duties_bn text not null default '', duties_en text not null default '',
  rank int not null default 100,
  unique (committee_id, title_en)
);
insert into public.committee_positions (committee_id, title_bn, title_en, duties_bn, duties_en, rank)
select c.id, p.* from public.committees c cross join (values
  ('সভাপতি', 'President', 'সভা পরিচালনা ও ক্লাবের সার্বিক নেতৃত্ব', 'Chairs meetings and leads the club', 1),
  ('সহ-সভাপতি', 'Vice President', 'সভাপতির অনুপস্থিতিতে দায়িত্ব পালন', 'Acts for the President when absent', 2),
  ('সাধারণ সম্পাদক', 'General Secretary', 'দৈনন্দিন কার্যক্রম, নথি ও সমন্বয়', 'Day-to-day operations, records and coordination', 3),
  ('যুগ্ম সম্পাদক', 'Joint Secretary', 'সাধারণ সম্পাদককে সহায়তা', 'Supports the General Secretary', 4),
  ('কোষাধ্যক্ষ', 'Treasurer', 'আয়-ব্যয়ের হিসাব ও রসিদ', 'Accounts, income, expenses and receipts', 5),
  ('সাংগঠনিক সম্পাদক', 'Organizing Secretary', 'সদস্য সংগ্রহ ও সাংগঠনিক কাজ', 'Membership drives and organisation', 6),
  ('ক্রীড়া সম্পাদক', 'Sports Secretary', 'সব খেলা ও দলের তত্ত্বাবধান', 'Oversees all sports and teams', 7),
  ('সহ-ক্রীড়া সম্পাদক', 'Assistant Sports Secretary', 'ক্রীড়া সম্পাদককে সহায়তা', 'Supports the Sports Secretary', 8),
  ('প্রচার সম্পাদক', 'Publicity Secretary', 'প্রচার, পোস্টার ও গণমাধ্যম', 'Publicity, posters and press', 9),
  ('আইটি ও মিডিয়া সম্পাদক', 'IT & Media Secretary', 'ওয়েবসাইট, সামাজিক মাধ্যম ও গ্যালারি', 'Website, social media and gallery', 10),
  ('শৃঙ্খলা সম্পাদক', 'Discipline Secretary', 'মাঠ ও সভার শৃঙ্খলা', 'Discipline at the ground and in meetings', 11),
  ('কার্যনির্বাহী সদস্য', 'Executive Member', 'কমিটির সিদ্ধান্তে অংশগ্রহণ', 'Takes part in committee decisions', 12)
) as p(tb, te, db, de, r) where c.kind = 'executive';
insert into public.committee_positions (committee_id, title_bn, title_en, rank)
select c.id, p.* from public.committees c cross join (values ('আহ্বায়ক', 'Convener', 1), ('সদস্য সচিব', 'Member Secretary', 2), ('সদস্য', 'Member', 3)) as p(tb, te, r)
where c.kind = 'sub';

create table public.committee_terms (
  id uuid primary key default gen_random_uuid(),
  name_bn text not null, name_en text not null,
  start_date date not null, end_date date not null,
  is_current boolean not null default false,
  check (end_date > start_date)
);
create unique index committee_one_current on public.committee_terms (is_current) where is_current;

create function public.switch_current_term() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_current then update public.committee_terms set is_current = false where is_current and id <> new.id; end if;
  return new;
end $$;
create trigger committee_terms_current before insert or update on public.committee_terms for each row execute function public.switch_current_term();

create table public.committee_assignments (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.committee_terms (id) on delete cascade,
  position_id uuid not null references public.committee_positions (id) on delete restrict,
  member_id uuid references public.members (id) on delete set null,
  name_bn text not null default '', name_en text not null default '',
  photo_url text,
  created_at timestamptz not null default now(),
  unique (term_id, position_id, member_id)
);
create index committee_assignments_term_idx on public.committee_assignments (term_id);

-- Names are copied so that past committees stay correct even if a member record changes later.
create function public.fill_assignment_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id is not null and new.name_bn = '' then
    select full_name_bn, full_name_en into new.name_bn, new.name_en from public.members where id = new.member_id;
  end if;
  if new.name_bn = '' then raise exception 'NAME_REQUIRED'; end if;
  return new;
end $$;
create trigger committee_assignment_name before insert or update on public.committee_assignments for each row execute function public.fill_assignment_name();

create view public.committee_directory with (security_invoker = on) as
select ca.id, ca.term_id, ca.member_id, ca.name_bn, ca.name_en, ca.photo_url, ca.position_id,
  p.title_bn, p.title_en, p.duties_bn, p.duties_en, p.rank, p.committee_id,
  c.key as committee_key, c.name_bn as committee_bn, c.name_en as committee_en, c.kind, c.sort_order
from public.committee_assignments ca
join public.committee_positions p on p.id = ca.position_id
join public.committees c on c.id = p.committee_id;

create function public.my_committee_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.committee_id from public.committee_assignments a
  join public.committee_positions p on p.id = a.position_id
  join public.committee_terms t on t.id = a.term_id and t.is_current
  where a.member_id = public.my_member_id();
$$;

-- ---------- events, RSVP, attendance ----------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title_bn text not null, title_en text not null default '',
  body_bn text not null default '', body_en text not null default '',
  kind text not null default 'event' check (kind in ('event', 'meeting', 'practice', 'ceremony')),
  audience text not null default 'public' check (audience in ('public', 'members', 'committee')),
  committee_id uuid references public.committees (id) on delete set null,
  location_bn text not null default '', location_en text not null default '',
  starts_at timestamptz not null, ends_at timestamptz,
  minutes text not null default '',
  created_at timestamptz not null default now(),
  check (audience <> 'committee' or committee_id is not null)
);
create index events_starts_idx on public.events (starts_at);

create table public.event_rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'not_going')),
  updated_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

create table public.attendance_records (
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  marked_by uuid references public.users (id) on delete set null default auth.uid(),
  marked_at timestamptz not null default now(),
  primary key (event_id, member_id)
);
create index attendance_member_idx on public.attendance_records (member_id);

-- ---------- complaints & suggestions ----------
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  tracking_no text not null unique default '',
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('complaint', 'suggestion')),
  subject text not null check (length(trim(subject)) >= 3),
  body text not null check (length(trim(body)) >= 5),
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'closed')),
  response text,
  responded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feedback_status_idx on public.feedback (status, created_at desc);
create trigger feedback_touch before update on public.feedback for each row execute function public.touch_updated_at();

create function public.feedback_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare y int := extract(year from public.local_today());
begin
  new.tracking_no := 'FB-' || y || '-' || lpad(public.next_counter('feedback', y)::text, 4, '0');
  new.status := 'open'; new.response := null;
  return new;
end $$;
create trigger feedback_number before insert on public.feedback for each row execute function public.feedback_number();

create function public.respond_feedback(p_id uuid, p_status text, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.feedback;
begin
  perform public.require_permission('feedback.manage');
  update public.feedback set status = p_status, response = nullif(trim(p_response), ''), responded_by = auth.uid() where id = p_id returning * into f;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.notify_user((select user_id from public.members where id = f.member_id), 'feedback',
    'আপনার ' || f.tracking_no || ' হালনাগাদ হয়েছে', f.tracking_no || ' was updated', coalesce(f.response, ''), coalesce(f.response, ''), '/portal/feedback');
end $$;

-- ============================================================
-- Finance
-- ============================================================
create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null, logo_url text, contact_name text, phone text, website text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.fee_plans (
  id uuid primary key default gen_random_uuid(),
  name_bn text not null, name_en text not null default '',
  amount numeric(12,2) not null check (amount > 0),
  frequency text not null default 'monthly' check (frequency in ('once', 'monthly', 'yearly')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.member_fees (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  fee_plan_id uuid not null references public.fee_plans (id) on delete restrict,
  period text not null,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  is_waived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, fee_plan_id, period)
);
create index member_fees_due_idx on public.member_fees (due_date);

create table public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique default '',
  kind text not null check (kind in ('income', 'expense')),
  category text not null check (category in ('member_fee', 'sponsorship', 'donation', 'entry_fee', 'prize', 'equipment', 'venue', 'transport', 'food', 'official', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  member_id uuid references public.members (id) on delete restrict,
  member_fee_id uuid references public.member_fees (id) on delete restrict,
  sponsor_id uuid references public.sponsors (id) on delete restrict,
  tournament_id uuid,
  party_name text not null default '',
  method text not null default 'cash' check (method in ('cash', 'bkash', 'nagad', 'rocket', 'bank')),
  reference text not null default '',
  description text not null default '',
  occurred_on date not null default public.local_today(),
  recorded_by uuid references public.users (id) on delete set null default auth.uid(),
  voided_at timestamptz, voided_by uuid references public.users (id) on delete set null, void_reason text,
  created_at timestamptz not null default now(),
  check (category <> 'member_fee' or (kind = 'income' and member_id is not null)),
  check (category <> 'sponsorship' or (kind = 'income' and sponsor_id is not null))
);
create index finance_tx_date_idx on public.finance_transactions (occurred_on desc);
create index finance_tx_member_idx on public.finance_transactions (member_id);
create index finance_tx_fee_idx on public.finance_transactions (member_fee_id);
create index finance_tx_tournament_idx on public.finance_transactions (tournament_id);

create function public.prepare_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare y int := extract(year from new.occurred_on); f public.member_fees; v_paid numeric;
begin
  if new.member_fee_id is not null then
    select * into f from public.member_fees where id = new.member_fee_id for update;
    select coalesce(sum(amount), 0) into v_paid from public.finance_transactions where member_fee_id = f.id and voided_at is null;
    if f.is_waived or v_paid + new.amount > f.amount then raise exception 'OVERPAYMENT'; end if;
    new.member_id := f.member_id; new.category := 'member_fee'; new.kind := 'income';
  end if;
  new.receipt_no := case new.kind when 'income' then 'BCS-R-' else 'BCS-V-' end || y || '-' || lpad(public.next_counter('receipt_' || new.kind, y)::text, 5, '0');
  new.recorded_by := auth.uid(); new.voided_at := null;
  return new;
end $$;
create trigger finance_tx_prepare before insert on public.finance_transactions for each row execute function public.prepare_transaction();

create function public.void_transaction(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_permission('finance.manage');
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  update public.finance_transactions set voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason) where id = p_id and voided_at is null;
  if not found then raise exception 'INVALID_STATUS'; end if;
end $$;

create function public.generate_member_fees(p_plan uuid, p_period text, p_due date) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.require_permission('finance.manage');
  insert into public.member_fees (member_id, fee_plan_id, period, amount, due_date)
  select m.id, p.id, trim(p_period), p.amount, p_due from public.members m, public.fee_plans p
  where p.id = p_plan and p.is_active and m.verification_status = 'approved' and m.is_active
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create view public.member_fee_status with (security_invoker = on) as
select f.id, f.member_id, f.period, f.amount, f.due_date, f.is_waived, f.created_at,
  p.name_bn as plan_bn, p.name_en as plan_en, m.full_name_bn, m.full_name_en, m.membership_id, m.mobile,
  coalesce(t.paid, 0) as paid,
  case when f.is_waived then 'waived' when coalesce(t.paid, 0) >= f.amount then 'paid'
       when f.due_date < public.local_today() then 'overdue' when coalesce(t.paid, 0) > 0 then 'partial' else 'due' end as status
from public.member_fees f
join public.fee_plans p on p.id = f.fee_plan_id
join public.members m on m.id = f.member_id
left join lateral (select sum(amount) as paid from public.finance_transactions x where x.member_fee_id = f.id and x.voided_at is null) t on true;

create view public.finance_ledger with (security_invoker = on) as
select t.*, coalesce(m.full_name_bn, s.name, nullif(t.party_name, '')) as party_bn, coalesce(m.full_name_en, s.name, nullif(t.party_name, '')) as party_en, m.membership_id
from public.finance_transactions t
left join public.members m on m.id = t.member_id
left join public.sponsors s on s.id = t.sponsor_id;

-- ---------- triggers ----------
do $$ declare t text; begin
  foreach t in array array['club_profile','news','notices','gallery_items','committee_terms','committee_assignments','committee_positions','events','feedback','sponsors','fee_plans','member_fees','finance_transactions'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;
create trigger club_profile_touch before update on public.club_profile for each row execute function public.touch_updated_at();

-- ---------- RLS ----------
do $$ declare t text; begin
  foreach t in array array['club_profile','timeline_entries','news','notices','gallery_items','committees','committee_positions','committee_terms','committee_assignments','events','event_rsvps','attendance_records','feedback','sponsors','fee_plans','member_fees','finance_transactions'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy club_read on public.club_profile for select using (true);
create policy club_write on public.club_profile for update to authenticated using ((select public.has_permission('club.manage')) or (select public.has_permission('content.manage'))) with check (true);
create policy timeline_read on public.timeline_entries for select using (true);
create policy timeline_write on public.timeline_entries for all to authenticated using ((select public.has_permission('club.manage')) or (select public.has_permission('content.manage')));
create policy news_read on public.news for select using ((is_published and published_at <= now()) or (select public.has_permission('content.manage')));
create policy news_write on public.news for all to authenticated using ((select public.has_permission('content.manage')));
create policy notices_read on public.notices for select using (
  (select public.has_permission('notices.manage'))
  or (published_at <= now() and (expires_at is null or expires_at > now()) and (audience = 'public' or (select public.my_member_id()) is not null)));
create policy notices_write on public.notices for all to authenticated using ((select public.has_permission('notices.manage')));
create policy gallery_read on public.gallery_items for select using (true);
create policy gallery_write on public.gallery_items for all to authenticated using ((select public.has_permission('content.manage')));

create policy committees_read on public.committees for select using (true);
create policy committees_write on public.committees for all to authenticated using ((select public.has_permission('committee.manage')));
create policy positions_read on public.committee_positions for select using (true);
create policy positions_write on public.committee_positions for all to authenticated using ((select public.has_permission('committee.manage')));
create policy terms_read on public.committee_terms for select using (true);
create policy terms_write on public.committee_terms for all to authenticated using ((select public.has_permission('committee.manage')));
create policy assignments_read on public.committee_assignments for select using (true);
create policy assignments_write on public.committee_assignments for all to authenticated using ((select public.has_permission('committee.manage')));

create policy events_read on public.events for select using (
  audience = 'public'
  or (audience = 'members' and (select public.my_member_id()) is not null)
  or (audience = 'committee' and committee_id in (select public.my_committee_ids()))
  or (select public.has_permission('events.manage')) or (select public.has_permission('attendance.manage')));
create policy events_write on public.events for all to authenticated using ((select public.has_permission('events.manage')));
create policy rsvps_read on public.event_rsvps for select to authenticated using (member_id = (select public.my_member_id()) or (select public.has_permission('events.manage')) or (select public.has_permission('attendance.manage')));
create policy rsvps_own on public.event_rsvps for all to authenticated using (member_id = (select public.my_member_id())) with check (member_id = (select public.my_member_id()));
create policy attendance_read on public.attendance_records for select to authenticated using (member_id = (select public.my_member_id()) or (select public.has_permission('attendance.manage')));
create policy attendance_write on public.attendance_records for all to authenticated using ((select public.has_permission('attendance.manage')));

create policy feedback_read on public.feedback for select to authenticated using (member_id = (select public.my_member_id()) or (select public.has_permission('feedback.manage')));
create policy feedback_insert on public.feedback for insert to authenticated with check (member_id = (select public.my_member_id()));

create policy sponsors_read on public.sponsors for select to authenticated using ((select public.has_permission('finance.manage')) or (select public.has_permission('reports.view')));
create policy sponsors_write on public.sponsors for all to authenticated using ((select public.has_permission('finance.manage')));
create policy fee_plans_read on public.fee_plans for select to authenticated using (true);
create policy fee_plans_write on public.fee_plans for all to authenticated using ((select public.has_permission('finance.manage')));
create policy member_fees_read on public.member_fees for select to authenticated using (member_id = (select public.my_member_id()) or (select public.has_permission('finance.manage')) or (select public.has_permission('reports.view')));
create policy member_fees_update on public.member_fees for update to authenticated using ((select public.has_permission('finance.manage')));
create policy finance_read on public.finance_transactions for select to authenticated using (member_id = (select public.my_member_id()) or (select public.has_permission('finance.manage')) or (select public.has_permission('reports.view')));
create policy finance_insert on public.finance_transactions for insert to authenticated with check ((select public.has_permission('finance.manage')));
