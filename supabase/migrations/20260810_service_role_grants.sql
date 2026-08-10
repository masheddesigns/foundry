-- ============================================================================
-- FOUNDRY — 2026-08-10: service_role table grants
--
-- This project has no ALTER DEFAULT PRIVILEGES, so tables created without an
-- explicit GRANT are invisible to the service_role role (permission denied on
-- SELECT/INSERT/UPDATE). Only the app's authenticated-role data path works.
--
-- Restores the standard Supabase posture: the service_role role can read and
-- write every public object (it still bypasses RLS by design, and the service
-- role key never ships in browser bundles — see verify-auth-security).
--
-- Idempotent: GRANT is a no-op if already granted.
-- ============================================================================

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
