-- ============================================================================
-- FOUNDRY — Function privilege diagnostic (SAFE / read-only)
--
-- Run in the Supabase SQL Editor against PRODUCTION after applying
-- supabase/migrations/20260810_move_rls_helpers_internal_schema.sql AND
-- supabase/migrations/20260810_final_security_definer_api_boundary.sql.
--
-- Expected after the wrapper architecture:
--   Section 1: `public` holds the 10 thin SECURITY INVOKER wrappers;
--     `internal` holds the 10 SECURITY DEFINER implementations + 4 RLS
--     helpers. anon_execute is true ONLY for public.get_invite_by_token(uuid)
--     and internal.get_invite_by_token(uuid); authenticated_execute is true
--     for all wrappers, all 10 implementations (wrapper -> impl delegation),
--     and the three policy helpers; public_execute is false everywhere.
--   Section 2: exactly ONE row — internal.get_invite_by_token(uuid) (the
--     read-only, token-scoped lookup required by the pre-auth join preview).
--   Section 3: ZERO rows — no SECURITY DEFINER function is executable by
--     authenticated in the exposed (public) schema; all 10 public functions
--     are now SECURITY INVOKER, so the Security Advisor's lint 0029 list
--     (public schema, prosecdef) is empty.
--   Section 4: every SECURITY DEFINER function carries a locked search_path
--     ('' ); wrappers and set_updated_at show prosecdef = false.
--   Section 5: every internal function shows prosecdef = t; every public
--     function (except handle_new_user) shows prosecdef = f.
--   Section 6: internal-schema helper grants — authenticated EXECUTE on the
--     three policy helpers (required for RLS), NO grants on get_user_org_role.
-- ============================================================================

-- 1) Complete function privilege inventory (public + internal).
select
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  (p.proacl is null or p.proacl::text ~ '^\{=') as public_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'internal')
  and p.prokind = 'f'
order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid);

-- 2) Remaining SECURITY DEFINER functions executable by anon.
--    Desired result: exactly one row (internal.get_invite_by_token). It is a
--    read-only, token-scoped lookup required by the pre-auth join preview.
--    (Intentional, documented warning: anon must be able to preview an invite.)
select
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'internal')
  and p.prokind = 'f'
  and p.prosecdef
  and has_function_privilege('anon', p.oid, 'EXECUTE')
order by n.nspname, p.proname;

-- 3) SECURITY DEFINER functions executable by authenticated in the EXPOSED
--    (public) schema. Desired result: ZERO rows. The 10 implementations now
--    live in `internal` (not PostgREST-exposed), and the public functions are
--    SECURITY INVOKER wrappers — so lint 0029 has nothing to flag in public.
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'EXECUTE')
order by p.proname;

-- 4) search_path audit: every SECURITY DEFINER function must carry a locked
--    search_path (''); every SECURITY INVOKER wrapper must NOT be definer.
select
  n.nspname as schema,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer,
  p.proconfig as config_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'internal')
  and p.prokind = 'f'
order by n.nspname, p.prosecdef desc, p.proname;

-- 5) Wrapper/implementation matrix: the 10 pairs must show public = invoker
--    (prosecdef f) and internal = definer (prosecdef t).
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'internal')
  and p.prokind = 'f'
  and p.proname in (
    'create_organization_with_owner', 'create_organization_invite',
    'get_invite_by_token', 'accept_organization_invite',
    'revoke_organization_invite', 'update_org_member_role',
    'remove_org_member', 'leave_organization', 'delete_organization',
    'update_organization'
  )
order by p.proname, n.nspname;

-- 6) Internal-schema helper grants (RLS policy helpers need authenticated
--    EXECUTE for policy evaluation — verified empirically; get_user_org_role
--    must have NO grants at all).
select
  n.nspname as schema,
  p.proname as function_name,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
  (p.proacl is null or p.proacl::text ~ '^\{=') as public_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'internal'
  and p.prokind = 'f'
order by p.proname;

-- 7) PostgREST exposure sanity: which schemas does PostgREST expose?
--    `internal` must NOT appear. (GUC may be absent outside a Supabase
--    instance — then it returns NULL; that is expected here.)
select current_setting('pgrst.db_schemas', true) as pgrst_db_schemas;
