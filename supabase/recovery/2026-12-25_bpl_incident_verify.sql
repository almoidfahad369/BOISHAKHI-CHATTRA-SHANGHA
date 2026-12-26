-- =============================================================================
-- BPL production restore — verification
-- =============================================================================
--
-- Run this after 2026-12-25_bpl_incident_restore.sql. It only reads, so it is
-- safe to run as often as needed.
--
-- It answers three questions:
--   1. Is every restored row exactly the payload of its own audit row?
--   2. Do the relationships between the restored rows hold up?
--   3. Is the live season "BPL 2027", which the club has been using since the
--      incident, exactly as it was?
-- =============================================================================

SET TIME ZONE 'UTC';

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
  -- 1. every restored row is the payload of its own audit row
  (SELECT count(*) FROM payload)                                                AS audit_payloads,
  (SELECT count(*) FROM live WHERE live_row IS NULL)                            AS rows_missing,
  (SELECT count(*) FROM diff)                                                   AS rows_different,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', e.key,
                                       'live', e.value, 'payload', d.old_data -> e.key) ORDER BY d.id, e.key)
     FROM diff d CROSS JOIN LATERAL jsonb_each(d.live_row) e
     WHERE (d.old_data -> e.key) IS DISTINCT FROM e.value)                      AS value_differences,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', k.key) ORDER BY d.id, k.key)
     FROM diff d CROSS JOIN LATERAL jsonb_object_keys(d.live_row) k(key)
     WHERE NOT (d.old_data ? k.key))                                            AS keys_only_in_live,
  (SELECT jsonb_agg(jsonb_build_object('audit_id', d.id, 'table', d.table_name, 'key', k.key) ORDER BY d.id, k.key)
     FROM diff d CROSS JOIN LATERAL jsonb_object_keys(d.old_data) k(key)
     WHERE NOT (d.live_row ? k.key))                                            AS keys_only_in_payload,
  -- 2. the relationships of the restored season
  (SELECT count(*) FROM public.bpl_settings s JOIN public.bpl_seasons x ON x.id = s.season_id
     WHERE s.id = '2b443338-006e-4b91-a5ea-df62b4d3b70e')                     AS settings_points_at_the_season,
  (SELECT count(*) FROM public.bpl_players p
     JOIN public.bpl_applications a ON a.id = p.application_id
     JOIN public.bpl_categories   c ON c.id = p.category_id
     JOIN public.bpl_seasons      s ON s.id = p.season_id
     WHERE p.season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8')              AS players_hang_together,
  (SELECT count(*) FROM public.bpl_awards aw
     WHERE aw.season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8'
       AND (aw.player_id IS NOT NULL OR aw.team_id IS NOT NULL))              AS awards_with_a_winner,
  (SELECT count(*) FROM public.bpl_points_table pt
     JOIN public.bpl_tournaments t ON t.id = pt.tournament_id
     JOIN public.bpl_teams       x ON x.id = pt.team_id
     WHERE pt.season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8'
       AND t.season_id = pt.season_id
       AND x.season_id = pt.season_id)                                         AS points_agree_with_their_season,
  (SELECT count(*) FROM public.bpl_matches m
     JOIN public.bpl_tournaments t ON t.id = m.tournament_id
     JOIN public.bpl_teams       x ON x.id = m.team_a_id
     JOIN public.bpl_teams       y ON y.id = m.team_b_id
     WHERE m.id = 'd5ecf3bc-239a-4935-bb92-0372b4154141'
       AND t.season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8'
       AND x.season_id = t.season_id
       AND y.season_id = t.season_id)                                         AS match_teams_agree,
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
       AND m.winner_team_id = (m.result_json->>'winner_team_id')::uuid
       AND m.completed_at = '2026-12-24 10:57:11.857599+00'::timestamptz)     AS match_result_and_toss,
  (SELECT count(*) FROM public.bpl_scorers s
     WHERE s.user_id = '6386a65f-de1e-4233-8201-bc252e88a259'
       AND s.permission_level = 'primary'
       AND s.is_active
       AND s.match_ids @> ARRAY['d5ecf3bc-239a-4935-bb92-0372b4154141']::uuid[]) AS scorer_assignment,
  (SELECT count(*) FROM public.bpl_scorers s
     WHERE s.user_id = '6386a65f-de1e-4233-8201-bc252e88a259'
       AND s.permission_level = 'read_only'
       AND s.is_active
       AND s.match_ids = '{}'::uuid[])                                        AS scorer_read_only_row,
  (SELECT count(*) FROM public.user_roles ur
     JOIN public.roles r ON r.id = ur.role_id
     WHERE ur.user_id = '6386a65f-de1e-4233-8201-bc252e88a259' AND r.key = 'match_scorer') AS match_scorer_role,
  (SELECT count(*) FROM public.bpl_points_table p
     WHERE p.updated_at = '2026-12-25 05:59:04.604364+00'::timestamptz
       AND p.played = 1 AND p.points IN (20, 4) AND p.nrr = 0
       AND NOT p.is_manual_override)                                         AS points_rows,
  (SELECT count(*) FROM public.bpl_player_stats s
     WHERE s.player_id IN ('bd14c512-203a-4411-acd3-258f8e661c45', '214fa371-d25f-4306-91c6-ddc9782859ce')) AS player_statistics,
  (SELECT count(*) FROM public.bpl_score_audit WHERE season_id = '7db68ea9-d009-4201-ab6c-75b0a5c1fae8')      AS audit_rows_on_the_season,
  (SELECT count(*) FROM public.bpl_score_audit WHERE match_id = 'd5ecf3bc-239a-4935-bb92-0372b4154141')       AS audit_rows_on_the_match,
  (SELECT count(*) FROM public.bpl_score_audit
     WHERE id IN (16, 41, 42) AND season_id IS NULL)                          AS audit_rows_that_never_had_a_season,
  -- 3. the live season "BPL 2027" is untouched
  (SELECT count(*) FROM public.bpl_seasons      WHERE id = 'cf88e9a2-6229-4018-a630-5da3d92aca62' AND is_active) AS live_season_active,
  (SELECT count(*) FROM public.bpl_teams        WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_teams,
  (SELECT count(*) FROM public.bpl_players      WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_players,
  (SELECT count(*) FROM public.bpl_applications WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_applications,
  (SELECT count(*) FROM public.bpl_categories   WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_categories,
  (SELECT count(*) FROM public.bpl_tournaments  WHERE season_id = 'cf88e9a2-6229-4018-a630-5da3d92aca62')      AS live_tournaments,
  (SELECT count(*) FROM public.bpl_matches      WHERE status = 'live')                                          AS live_matches_running,
  (SELECT count(*) FROM public.bpl_balls)                                                                   AS live_balls,
  (SELECT count(*) FROM public.team_roles)                                                                   AS live_team_roles,
  (SELECT count(*) FROM public.bpl_seasons WHERE is_active)                                                   AS active_seasons,
  (SELECT count(*) FROM public.bpl_settings)                                                                  AS settings_rows,
  (SELECT count(*) FROM public.bpl_scorers)                                                                   AS scorer_rows,
  (SELECT count(*) FROM public.user_roles)                                                                    AS user_role_rows;
