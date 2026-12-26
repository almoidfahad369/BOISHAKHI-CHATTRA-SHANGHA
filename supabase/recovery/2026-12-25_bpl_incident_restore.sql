-- =============================================================================
-- BPL production restore — incident of 2026-12-25 08:49:12.211434+00
-- =============================================================================
--
-- WHAT HAPPENED
--   A destructive smoke test ran a DO block on the live database without an
--   explicit transaction, so it auto-committed and removed the whole BPL
--   dataset of the season "BPL 2026": exactly 24 rows over 12 tables.
--
-- WHERE THE DATA COMES FROM
--   public.audit_logs.old_data. The delete itself was audited, so every lost
--   row kept its full payload. The 24 incident audits are ids 142-151 and
--   153-166 (id 152 is a bpl_matches update, not a delete).
--
-- WHAT THIS SCRIPT DOES
--   Re-inserts those 24 rows with their original ids, values and timestamps,
--   and puts back the season and match links of the semantic audit trail
--   that the same deletes had emptied.
--
-- WHAT IT DOES NOT TOUCH
--   The club used the app after the incident and built a new active season
--   "BPL 2027" (cf88e9a2-6229-4018-a630-5da3d92aca62) with its own teams,
--   players, categories, tournament and a match that is being scored. That
--   data belongs to the new season and is left exactly as it is. The season
--   restored here is inactive, so it does not take the active seat away from
--   BPL 2027 and it does not appear as the current season anywhere.
--
-- WHY THE ORDER MATTERS
--   1. bpl_seasons first: bpl_settings and everything else hang off it.
--      Inserting the season runs bpl_season_rules(), which creates a settings
--      row with the column defaults. That row is removed and replaced by the
--      recovered one, because the recovered row owns its own id and its own
--      updated_at (bpl_settings_touch only rewrites updated_at on UPDATE).
--   2. bpl_points_table before bpl_matches: inserting the completed match
--      runs bpl_match_after() -> bpl_recalc_points(), which would otherwise
--      create the points rows with fresh ids. Inserting them first keeps the
--      recovered ids; the recalculation then reproduces the same values and
--      only restamps updated_at, which is put back afterwards.
--   3. bpl_scorers before user_roles: assigning the match_scorer role runs
--      bpl_role_changed(), which upserts the scorer rows. Restoring the
--      scorer rows first means the upsert finds them already in place and
--      leaves their ids and match_ids alone.
--
-- TRIGGERS THAT ARE DELIBERATELY ALLOWED TO WORK
--   The season guard, the team/player/application/match rules, the audit
--   trail and the points/statistics recalculation all run as usual. They are
--   part of the database, not part of the damage. app.bpl is switched on for
--   the match insert only, exactly like the scoring workflow does, because
--   both recovered teams were soft-deleted before the incident.
--
-- HOW TO RUN IT
--   Dry run  : replace the final COMMIT with ROLLBACK.
--   Live run : run it as it is.
--   Afterwards run 2026-12-25_bpl_incident_verify.sql.
-- =============================================================================

BEGIN;

-- The validation compares the restored rows with the audit payloads as
-- jsonb, so the session must render timestamps the same way the audit did.
SET LOCAL TIME ZONE 'UTC';

-- -----------------------------------------------------------------------------
-- 1. Season — audit 165
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_seasons
  (id, name, name_en, year, is_active, settings_json, archived_at, created_at, rules_bn, rules_en, banner_url)
VALUES
  ('7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'BPL 2026', '', 2026, false,
   '{"squad_max": 15, "team_budget": 0, "registration_open": false, "registration_deadline": "2026-12-31"}'::jsonb,
   NULL, '2026-12-23 20:29:31.893782+00'::timestamptz, '', '', NULL);

-- -----------------------------------------------------------------------------
-- 2. Settings — audit 166
--    The insert of the season above created a settings row with the column
--    defaults (points_win 2, points_tie 1, points_loss 0, a fresh id and
--    updated_at = now()). It is not the recovered row, so it goes and the
--    recovered row takes its place with its own id and its own updated_at.
-- -----------------------------------------------------------------------------
DELETE FROM public.bpl_settings
WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8';

INSERT INTO public.bpl_settings
  (id, season_id, points_win, points_tie, points_loss, nrr_enabled, dls_enabled,
   auto_strike_rotation, overs_per_match, players_per_side, updated_at, auto_end_innings, undo_window_minutes)
VALUES
  ('2b443338-006e-4b91-a5ea-df62b4d3b70e', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   20, 20, 4, true, false, true, 20, 11,
   '2026-12-24 10:48:59.470342+00'::timestamptz, true, 0);

-- -----------------------------------------------------------------------------
-- 3. Categories — audits 149, 162, 163, 164
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_categories (id, season_id, code, label, priority_order, is_active, created_at) VALUES
  ('40a26b07-528b-4205-a110-4397f1126245', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'A', 'A', 0, true, '2026-12-25 08:00:57.431286+00'::timestamptz),
  ('d9faa679-a381-4a11-8f38-e1c0ae0dc8fa', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'B', 'B', 1, true, '2026-12-25 08:00:57.431286+00'::timestamptz),
  ('1f2a3053-d082-4706-a4d6-fe3f42b986fc', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'C', 'C', 2, true, '2026-12-25 08:00:57.431286+00'::timestamptz),
  ('5e3644a0-3fc5-4531-a14c-f8522cf328de', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'D', 'D', 3, true, '2026-12-25 08:00:57.431286+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 4. Teams — audits 160, 161
--    Both teams were soft-deleted at 05:34 on the same morning, before the
--    incident, so deleted_at is part of the recovered state.
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_teams
  (id, season_id, name, name_en, short_name, color, logo_url, captain_player_id,
   purse_budget, remaining_budget, deleted_at, created_at, team_admin_id, max_squad_size)
VALUES
  ('7af8a326-decc-4b5d-a5ed-a4add4dd7747', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   'Fahad king', '', 'Fahad', '#72cc62', 'public-media/2026/a26b5e0e-8724-4354-90a0-74145f771b19.jpg',
   NULL, 0, 0, '2026-12-25 05:34:43.276776+00'::timestamptz, '2026-12-23 20:42:32.603965+00'::timestamptz, NULL, NULL),
  ('c4c33e36-4e4b-4dae-8fbf-590e21be41ea', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   'Mashuk Billah', '', 'Mashu', '#0b6e2e', 'public-media/2026/247fab32-678d-48e0-a9df-3dde73de79e4.jpg',
   NULL, 0, 0, '2026-12-25 05:34:47.729383+00'::timestamptz, '2026-12-23 20:46:07.511084+00'::timestamptz, NULL, NULL);

-- -----------------------------------------------------------------------------
-- 5. Applications — audits 143, 148
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_applications
  (id, member_id, season_id, playing_role, batting_style, bowling_style, experience,
   preferred_team_id, photo_url, status, rejection_reason, reviewed_by, reviewed_at, created_at)
VALUES
  ('810556ec-790d-47d9-a4a4-d4d00a7de688', 'e607ba05-a0ca-43a4-a984-5b48998e7372', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   'batsman', 'right', 'none', '', NULL,
   'member-docs/fc51a9d9-2dbe-4e1c-adf3-920002dd2d74/photo-bf4ebf23-ebbc-47be-9772-5ebfdbf12efa.jpg',
   'approved', NULL, '0cdda465-9fb4-43f9-8c49-77c503181b00',
   '2026-12-25 05:56:14.440388+00'::timestamptz, '2026-12-25 05:56:14.440388+00'::timestamptz),
  ('583b77e7-3e5d-4bdc-9676-83f2877ef45a', '82f71953-8a42-4c65-8614-d825a7b192cb', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   'batsman', 'right', 'none', '', NULL,
   'member-docs/6386a65f-de1e-4233-8201-bc252e88a259/photo-39f4f01e-49ff-48bb-aa63-43b0ec036d33.jpg',
   'approved', NULL, '0cdda465-9fb4-43f9-8c49-77c503181b00',
   '2026-12-25 05:56:05.12428+00'::timestamptz, '2026-12-25 05:56:05.12428+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 6. Players — audits 142, 147
--    Both players are without a team and without a price, so the squad
--    counters stay empty.
--    The Bengali names are written as Unicode escapes so that the bytes are
--    the ones of the audit payload and nothing else:
--      ণ  = U+0985 U+09AD U+09BF U+0020 U+09A6 U+09A4 U+09CD U+09A4
--      আল মুৈদ ফাহাদ = U+0986 U+09B2 U+0020 U+09AE U+09C1 U+0988 U+09A6 U+0020 U+09AB U+09BE U+09B9 U+09BE U+09A6
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_players
  (id, application_id, member_id, season_id, team_id, availability_status, is_captain,
   is_wicketkeeper, name_bn, name_en, playing_role, jersey_no, price, created_at, category_id)
VALUES
  ('bd14c512-203a-4411-acd3-258f8e661c45', '810556ec-790d-47d9-a4a4-d4d00a7de688',
   'e607ba05-a0ca-43a4-a984-5b48998e7372', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   NULL, 'available', false, false, U&'\0985\09AD\09BF \09A6\09A4\09CD\09A4', 'OVI DUTTA', 'batsman', NULL, 0,
   '2026-12-25 05:56:14.440388+00'::timestamptz, '40a26b07-528b-4205-a110-4397f1126245'),
  ('214fa371-d25f-4306-91c6-ddc9782859ce', '583b77e7-3e5d-4bdc-9676-83f2877ef45a',
   '82f71953-8a42-4c65-8614-d825a7b192cb', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   NULL, 'available', false, false, U&'\0986\09B2 \09AE\09C1\0988\09A6 \09AB\09BE\09B9\09BE\09A6', 'Al Moid Fahad', 'batsman', NULL, 0,
   '2026-12-25 05:56:05.12428+00'::timestamptz, 'd9faa679-a381-4a11-8f38-e1c0ae0dc8fa');

-- -----------------------------------------------------------------------------
-- 7. Awards — audits 144, 145, 146, 158, 159
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_awards (id, season_id, award, team_id, player_id, created_at) VALUES
  ('d2277422-45ed-47d4-af72-33669218b259', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'best_batsman',     NULL, '214fa371-d25f-4306-91c6-ddc9782859ce', '2026-12-25 05:56:40.684317+00'::timestamptz),
  ('db2f0116-4f55-463d-83e4-5715902eebf1', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'best_bowler',      NULL, '214fa371-d25f-4306-91c6-ddc9782859ce', '2026-12-25 05:56:40.684317+00'::timestamptz),
  ('3b9c6ed9-778e-4629-967c-8ae557f20355', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'best_all_rounder', NULL, '214fa371-d25f-4306-91c6-ddc9782859ce', '2026-12-25 05:56:40.684317+00'::timestamptz),
  ('7b52ddd4-2626-4d41-b66c-42b9f816e549', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'champion',  '7af8a326-decc-4b5d-a5ed-a4add4dd7747', NULL, '2026-12-25 05:57:31.007925+00'::timestamptz),
  ('54bf90c4-61a8-408c-afc4-a63a4e9c39e8', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', 'runner_up', 'c4c33e36-4e4b-4dae-8fbf-590e21be41ea', NULL, '2026-12-25 05:57:31.007925+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 8. Tournament — audit 157
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_tournaments (id, season_id, name, name_en, format, overs_per_match, settings_json, created_at) VALUES
  ('5ccec3b7-9ab4-4361-881e-661c08f11825', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8',
   'BPL 2027', '', 'round_robin', 20, '{"slot_minutes": 180}'::jsonb, '2026-12-23 20:39:05.441541+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 9. Points table — audits 154, 155
--    These go in before the match so that the ids stay the recovered ones.
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_points_table
  (id, season_id, tournament_id, team_id, group_name, played, won, lost, tie, points, nrr, is_manual_override, updated_at)
VALUES
  ('137e3fc8-25ac-496b-8009-c948c9ef1a80', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', '5ccec3b7-9ab4-4361-881e-661c08f11825',
   '7af8a326-decc-4b5d-a5ed-a4add4dd7747', 'A', 1, 1, 0, 0, 20, 0, false, '2026-12-25 05:59:04.604364+00'::timestamptz),
  ('cd5cd187-0f4c-4a76-a1dc-cef8ec11c59f', '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', '5ccec3b7-9ab4-4361-881e-661c08f11825',
   'c4c33e36-4e4b-4dae-8fbf-590e21be41ea', 'A', 1, 0, 1, 0, 4, 0, false, '2026-12-25 05:59:04.604364+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 10. Match — audit 156
--     winner_team_id and mom_player_id are generated columns, so they are
--     left out of the insert. winner_team_id is rebuilt from result_json and
--     comes out as the recovered value.
--     app.bpl is switched on for this insert only, the same way the scoring
--     workflow does it, because both recovered teams are soft-deleted.
-- -----------------------------------------------------------------------------
SELECT set_config('app.bpl', 'on', true);

INSERT INTO public.bpl_matches
  (id, tournament_id, match_no, stage, round, bracket_pos, group_name, team_a_id, team_b_id,
   slot_a, slot_b, next_match_id, next_slot, venue, umpire_id, umpire_name, match_datetime,
   status, toss_info_json, result_json, primary_scorer_id, is_locked, completed_at, created_at, public_slug)
VALUES
  ('d5ecf3bc-239a-4935-bb92-0372b4154141', '5ccec3b7-9ab4-4361-881e-661c08f11825',
   1, 'group', 1, 0, 'A', '7af8a326-decc-4b5d-a5ed-a4add4dd7747', 'c4c33e36-4e4b-4dae-8fbf-590e21be41ea',
   NULL, NULL, NULL, NULL, '', 'e607ba05-a0ca-43a4-a984-5b48998e7372', U&'\0985\09AD\09BF \09A6\09A4\09CD\09A4',
   '2026-12-23 20:54:00+00'::timestamptz, 'completed',
   '{"decision": "bat", "winner_team_id": "7af8a326-decc-4b5d-a5ed-a4add4dd7747"}'::jsonb,
   '{"note": "Good", "type": "runs", "margin": 121, "declared": true, "winner_team_id": "7af8a326-decc-4b5d-a5ed-a4add4dd7747"}'::jsonb,
   NULL, false, '2026-12-24 10:57:11.857599+00'::timestamptz, '2026-12-23 20:55:17.238925+00'::timestamptz,
   'bpl-114b453170');

SELECT set_config('app.bpl', '', true);

-- -----------------------------------------------------------------------------
-- 11. Points table timestamps
--     bpl_match_after() recalculated the two points rows above and restamped
--     updated_at with now(). The values came out the same; the moment the
--     recalculation ran is put back to the recovered one.
-- -----------------------------------------------------------------------------
UPDATE public.bpl_points_table
SET updated_at = '2026-12-25 05:59:04.604364+00'::timestamptz
WHERE id IN ('137e3fc8-25ac-496b-8009-c948c9ef1a80', 'cd5cd187-0f4c-4a76-a1dc-cef8ec11c59f');

-- -----------------------------------------------------------------------------
-- 12. Scorers — audits 150, 151
--     These go in before the role, so that bpl_role_changed() finds them
--     already in place and leaves their ids and match_ids alone.
-- -----------------------------------------------------------------------------
INSERT INTO public.bpl_scorers (id, user_id, match_ids, permission_level, is_active, created_at) VALUES
  ('bf2710e4-6a47-4084-bd3b-9ac5b07b9b88', '6386a65f-de1e-4233-8201-bc252e88a259',
   '{}'::uuid[], 'read_only', true, '2026-12-24 05:53:53.217369+00'::timestamptz),
  ('72d08264-4d61-4904-a170-e6e14b5207e5', '6386a65f-de1e-4233-8201-bc252e88a259',
   ARRAY['d5ecf3bc-239a-4935-bb92-0372b4154141']::uuid[], 'primary', true, '2026-12-24 05:53:53.217369+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 13. The match_scorer role — audit 153
--     bpl_role_changed() runs here and upserts the two scorer rows above.
--     They are already there with is_active = true, so nothing moves.
-- -----------------------------------------------------------------------------
INSERT INTO public.user_roles (user_id, role_id, assigned_by, created_at) VALUES
  ('6386a65f-de1e-4233-8201-bc252e88a259', 10, '0cdda465-9fb4-43f9-8c49-77c503181b00', '2026-12-24 05:53:53.217369+00'::timestamptz);

-- -----------------------------------------------------------------------------
-- 14. The semantic audit trail of the old season
--     The deletes emptied the season_id and match_id of every audit row of
--     the old season, because those columns are ON DELETE SET NULL. The
--     rows themselves were never lost. Their original links are known
--     exactly from the bpl_log() call sites:
--       season_activated / season_archived / season_restored -> p_season
--       application_approved                                -> a.season_id
--       settings_changed, awards_saved, team_deleted,
--       player_deleted, application_deleted, category_deleted,
--       tournament_deleted, season_deleted                  -> the season
--       match_lock, match_unlock, result_declared,
--       scorer_assigned                                     -> the match
--     Rows 16, 41 and 42 (role_change and scorer_deleted) were written
--     without a season and stay empty.
-- -----------------------------------------------------------------------------
UPDATE public.bpl_score_audit
SET season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8', match_id = 'd5ecf3bc-239a-4935-bb92-0372b4154141'
WHERE id IN (11, 12, 13, 14, 17, 19, 20, 30, 36, 37, 43) AND season_id IS NULL;

UPDATE public.bpl_score_audit
SET season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8'
WHERE id IN (9, 10, 15, 18, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 38, 39, 40, 44, 45)
  AND season_id IS NULL;

-- -----------------------------------------------------------------------------
-- 15. The guard
--     If a single restored row is missing or differs from its own audit
--     payload, the transaction is stopped here and nothing is committed.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_missing int;
  v_mismatch int;
BEGIN
  WITH payload AS (
    SELECT id, table_name, old_data
    FROM public.audit_logs
    WHERE id BETWEEN 142 AND 166 AND action = 'delete' AND id <> 152
  ),
  live AS (
    SELECT p.old_data,
      CASE p.table_name
        WHEN 'bpl_seasons'      THEN (SELECT to_jsonb(t) FROM public.bpl_seasons t      WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_settings'     THEN (SELECT to_jsonb(t) FROM public.bpl_settings t     WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_categories'   THEN (SELECT to_jsonb(t) FROM public.bpl_categories t   WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_teams'        THEN (SELECT to_jsonb(t) FROM public.bpl_teams t        WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_applications' THEN (SELECT to_jsonb(t) FROM public.bpl_applications t WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_players'      THEN (SELECT to_jsonb(t) FROM public.bpl_players t      WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_awards'       THEN (SELECT to_jsonb(t) FROM public.bpl_awards t       WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_tournaments'  THEN (SELECT to_jsonb(t) FROM public.bpl_tournaments t  WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_points_table' THEN (SELECT to_jsonb(t) FROM public.bpl_points_table t WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_matches'      THEN (SELECT to_jsonb(t) FROM public.bpl_matches t      WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'bpl_scorers'      THEN (SELECT to_jsonb(t) FROM public.bpl_scorers t      WHERE t.id      = (p.old_data->>'id')::uuid)
        WHEN 'user_roles'       THEN (SELECT to_jsonb(t) FROM public.user_roles t       WHERE t.user_id = (p.old_data->>'user_id')::uuid
                                                                                            AND t.role_id  = (p.old_data->>'role_id')::smallint)
      END AS live_row
    FROM payload p
  )
  SELECT count(*) FILTER (WHERE live_row IS NULL),
         count(*) FILTER (WHERE live_row IS DISTINCT FROM old_data)
  INTO v_missing, v_mismatch
  FROM live;

  IF v_missing <> 0 OR v_mismatch <> 0 THEN
    RAISE EXCEPTION 'RESTORE_VALIDATION_FAILED missing=% mismatch=%', v_missing, v_mismatch;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 16. Validation inside the same transaction
--     Every restored row is compared with the payload of its own audit row,
--     field by field, as jsonb. Any difference is listed.
-- -----------------------------------------------------------------------------
WITH payload AS (
  SELECT id, table_name, old_data
  FROM public.audit_logs
  WHERE id BETWEEN 142 AND 166 AND action = 'delete' AND id <> 152
),
live AS (
  SELECT p.id, p.table_name, p.old_data,
    CASE p.table_name
      WHEN 'bpl_seasons'      THEN (SELECT to_jsonb(t) FROM public.bpl_seasons t      WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_settings'     THEN (SELECT to_jsonb(t) FROM public.bpl_settings t     WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_categories'   THEN (SELECT to_jsonb(t) FROM public.bpl_categories t   WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_teams'        THEN (SELECT to_jsonb(t) FROM public.bpl_teams t        WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_applications' THEN (SELECT to_jsonb(t) FROM public.bpl_applications t WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_players'      THEN (SELECT to_jsonb(t) FROM public.bpl_players t      WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_awards'       THEN (SELECT to_jsonb(t) FROM public.bpl_awards t       WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_tournaments'  THEN (SELECT to_jsonb(t) FROM public.bpl_tournaments t  WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_points_table' THEN (SELECT to_jsonb(t) FROM public.bpl_points_table t WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_matches'      THEN (SELECT to_jsonb(t) FROM public.bpl_matches t      WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'bpl_scorers'      THEN (SELECT to_jsonb(t) FROM public.bpl_scorers t      WHERE t.id      = (p.old_data->>'id')::uuid)
      WHEN 'user_roles'       THEN (SELECT to_jsonb(t) FROM public.user_roles t       WHERE t.user_id = (p.old_data->>'user_id')::uuid
                                                                                          AND t.role_id  = (p.old_data->>'role_id')::smallint)
    END AS live_row
  FROM payload p
),
diff AS (
  SELECT id, table_name, old_data, live_row FROM live WHERE live_row IS DISTINCT FROM old_data
)
SELECT
  (SELECT count(*) FROM payload)                                                     AS payload_rows,
  (SELECT count(*) FROM live WHERE live_row IS NULL)                                 AS missing_rows,
  (SELECT count(*) FROM diff)                                                        AS mismatched_rows,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', e.key,
                                       'live_value', e.value, 'payload_value', d.old_data -> e.key)
                    ORDER BY d.id, e.key)
     FROM diff d CROSS JOIN LATERAL jsonb_each(d.live_row) e
     WHERE (d.old_data -> e.key) IS DISTINCT FROM e.value)                           AS value_differences,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', k.key) ORDER BY d.id, k.key)
     FROM diff d CROSS JOIN LATERAL jsonb_object_keys(d.live_row) k(key)
     WHERE NOT (d.old_data ? k.key))                                                 AS keys_only_in_live,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', k.key) ORDER BY d.id, k.key)
     FROM diff d CROSS JOIN LATERAL jsonb_object_keys(d.old_data) k(key)
     WHERE NOT (d.live_row ? k.key))                                                 AS keys_only_in_payload,
  -- the 24 restored rows, counted in their own season
  (SELECT count(*) FROM public.bpl_seasons      WHERE id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_seasons,
  (SELECT count(*) FROM public.bpl_settings     WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_settings,
  (SELECT count(*) FROM public.bpl_categories   WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_categories,
  (SELECT count(*) FROM public.bpl_teams        WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_teams,
  (SELECT count(*) FROM public.bpl_applications WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_applications,
  (SELECT count(*) FROM public.bpl_players      WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_players,
  (SELECT count(*) FROM public.bpl_awards       WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_awards,
  (SELECT count(*) FROM public.bpl_tournaments  WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8') AS restored_tournaments,
  (SELECT count(*) FROM public.bpl_points_table WHERE tournament_id = '5ccec3b7-9ab4-4361-881e-661c08f11825') AS restored_points,
  (SELECT count(*) FROM public.bpl_matches      WHERE id = 'd5ecf3bc-239a-4935-bb92-0372b4154141')          AS restored_matches,
  (SELECT count(*) FROM public.bpl_scorers      WHERE user_id = '6386a65f-de1e-4233-8201-bc252e88a259')       AS restored_scorers,
  (SELECT count(*) FROM public.user_roles       WHERE user_id = '6386a65f-de1e-4233-8201-bc252e88a259' AND role_id = 10) AS restored_role,
  -- the live season "BPL 2027" must be exactly as it was
  (SELECT count(*) FROM public.bpl_seasons      WHERE id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')             AS live_season,
  (SELECT count(*) FROM public.bpl_teams        WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_teams,
  (SELECT count(*) FROM public.bpl_players      WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_players,
  (SELECT count(*) FROM public.bpl_applications WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_applications,
  (SELECT count(*) FROM public.bpl_matches      WHERE status = 'live')                                          AS live_matches_running,
  (SELECT count(*) FROM public.bpl_balls)                                                                   AS live_balls,
  (SELECT count(*) FROM public.team_roles)                                                                   AS live_team_roles,
  (SELECT count(*) FROM public.bpl_seasons WHERE is_active)                                                   AS active_seasons,
  -- the parts that carry the meaning of the restored match
  (SELECT count(*) FROM public.bpl_matches m
     WHERE m.id = 'd5ecf3bc-239a-4935-bb92-0372b4154141'
       AND m.status = 'completed'
       AND m.result_json->>'type' = 'runs'
       AND m.result_json->>'margin' = '121'
       AND m.result_json->>'note' = 'Good'
       AND m.result_json->>'declared' = 'true'
       AND m.toss_info_json->>'decision' = 'bat'
       AND m.toss_info_json->>'winner_team_id' = '7af8a326-decc-4b5d-a5ed-a4add4dd7747'
       AND m.winner_team_id = '7af8a326-decc-4b5d-a5ed-a4add4dd7747'
       AND m.winner_team_id = (m.result_json->>'winner_team_id')::uuid)                                       AS match_result_intact,
  (SELECT count(*) FROM public.bpl_scorers s
     WHERE s.permission_level = 'primary'
       AND s.match_ids @> ARRAY['d5ecf3bc-239a-4935-bb92-0372b4154141']::uuid[])                            AS scorer_assignment_intact,
  (SELECT count(*) FROM public.bpl_points_table p
     WHERE p.updated_at = '2026-12-25 05:59:04.604364+00'::timestamptz)                                      AS points_timestamps_intact,
  (SELECT count(*) FROM public.bpl_score_audit
     WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8')                                               AS audit_rows_on_the_season,
  (SELECT count(*) FROM public.bpl_score_audit
     WHERE match_id = 'd5ecf3bc-239a-4935-bb92-0372b4154141')                                                AS audit_rows_on_the_match,
  (SELECT count(*) FROM public.bpl_player_stats)                                                              AS player_stats,
  (SELECT count(*) FROM public.audit_logs WHERE created_at >= now())                                          AS restore_audit_rows;

COMMIT;
