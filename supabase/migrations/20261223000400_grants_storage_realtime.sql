-- Explicit grants (new Supabase projects no longer grant these implicitly) + storage + realtime

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant usage on all sequences in schema public to authenticated;

grant select on public.areas, public.club_profile, public.timeline_entries, public.news, public.notices, public.gallery_items,
  public.committees, public.committee_positions, public.committee_terms, public.committee_assignments, public.committee_directory, public.events,
  public.sports, public.venues, public.tournaments, public.teams, public.team_summary, public.tournament_players, public.auction_state, public.auction_bids,
  public.matches, public.innings, public.deliveries, public.match_events, public.tournament_results,
  public.batting_card, public.bowling_card, public.player_stats, public.points_table, public.match_list, public.tournament_list to anon;
grant select on all tables in schema public to authenticated;
revoke select on public.counters, public.rate_limits from authenticated;

grant insert, update, delete on public.areas, public.timeline_entries, public.news, public.notices, public.gallery_items, public.committees, public.committee_positions,
  public.committee_terms, public.committee_assignments, public.events, public.event_rsvps, public.attendance_records, public.sponsors, public.fee_plans,
  public.sports, public.venues, public.tournaments, public.teams, public.tournament_players, public.matches, public.match_events, public.tournament_results, public.user_roles to authenticated;
grant update on public.club_profile, public.members to authenticated;
grant update (full_name, mobile, is_active) on public.users to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update (is_waived) on public.member_fees to authenticated;
grant insert on public.feedback, public.finance_transactions to authenticated;

-- Functions: nothing is callable unless listed here.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.has_permission(text), public.is_staff(), public.my_member_id(), public.my_committee_ids(), public.my_area_id(), public.local_today(),
  public.public_stats() to anon, authenticated;
grant execute on function public.my_access(), public.member_picker(), public.verify_member_area(uuid, text), public.approve_member(uuid), public.reject_member(uuid, text),
  public.resubmit_my_application(uuid, text, text), public.update_my_profile(jsonb), public.request_profile_change(jsonb, text), public.review_profile_change(uuid, boolean, text),
  public.respond_feedback(uuid, text, text), public.void_transaction(uuid, text), public.generate_member_fees(uuid, text, date), public.join_tournament(uuid, text, text, text, text),
  public.auction_open_player(uuid, uuid), public.place_bid(uuid, uuid, int), public.auction_close_player(uuid, boolean), public.auction_control(uuid, text),
  public.start_match(uuid, uuid, text), public.set_match_result(uuid, text, uuid, text, int, int, jsonb, uuid), public.set_man_of_match(uuid, uuid),
  public.start_innings(uuid, uuid, uuid, uuid, uuid), public.record_ball(uuid, int, text, int, text, uuid, uuid, uuid), public.undo_ball(uuid),
  public.set_crease(uuid, uuid, uuid, uuid), public.close_innings(uuid) to authenticated;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-media', 'public-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('member-docs', 'member-docs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "public media write" on storage.objects for insert to authenticated with check (bucket_id = 'public-media' and (select public.is_staff()));
create policy "member docs read" on storage.objects for select to authenticated
  using (bucket_id = 'member-docs' and ((select public.has_permission('members.view')) or (storage.foldername(name))[1] = (select auth.uid())::text));

-- ---------- realtime ----------
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['auction_state','auction_bids','tournament_players','matches','innings','deliveries','match_events','notifications'] loop
      execute format('alter publication supabase_realtime add table public.%I', t);
    end loop;
  end if;
end $$;
