-- ============================================================
-- The permissions of the BPL delete functions.
-- ============================================================
-- public.bpl_delete is the only door into a BPL delete: it asks for a reason,
-- writes the audit row and removes the row. public.bpl_drop_player and
-- public.bpl_guard_season_delete are its helpers, they only work from inside
-- it, so nobody may call them on their own.
--
-- A hosted project gives every new function to the API roles by default, so
-- the permissions are written down here instead of being left to that.
-- bpl_delete stays open for the signed in staff, the two helpers stay with the
-- server only.

revoke execute on function public.bpl_delete(text, uuid, text), public.bpl_drop_player(uuid), public.bpl_guard_season_delete(uuid) from public, anon, authenticated;
grant execute on function public.bpl_delete(text, uuid, text) to service_role, authenticated;
grant execute on function public.bpl_drop_player(uuid), public.bpl_guard_season_delete(uuid) to service_role;
