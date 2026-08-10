-- ============================================================================
-- FOUNDRY — Settlements schema diagnostic (SAFE / read-only)
--
-- Run this entire script in the Supabase SQL Editor against PRODUCTION.
-- It only reads catalogs; it creates/alters nothing. Copy-paste the output
-- back for review, or verify the checks yourself as you read each section.
--
-- Expected result after the fix:
--   1. settlements table exists, 13 columns
--   2. split_balances view definition contains profile_id and paid_by and
--      does NOT contain user_id
--   3. transaction_splits.profile_id exists, NO user_id column
--   4. profiles.upi_id exists
--   5. organization_members.user_id exists
--   6. two policies on settlements
--   7. settlements FKs -> organizations/transactions/transaction_splits/profiles
--   8. split_balances exposes: split_id, transaction_id, organization_id,
--      paid_by, profile_id, amount, settled_amount, outstanding, is_settled
-- ============================================================================

-- 1) Does the settlements table exist, and what are its columns?
select
  column_name,
  data_type,
  is_nullable,
  coalesce(column_default, '') as column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'settlements'
order by ordinal_position;

-- 2) Current split_balances definition (look for user_id here — must be gone)
select pg_get_viewdef('public.split_balances'::regclass, true) as view_definition;

-- 3) transaction_splits columns — profile_id must exist, user_id must NOT
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'transaction_splits'
order by ordinal_position;

-- 4) profiles.upi_id (needed by the UPI update path)
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name = 'upi_id';

-- 5) organization_members.user_id (used by the RLS helpers)
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'organization_members'
  and column_name = 'user_id';

-- 6) RLS policies on settlements (expect the two named policies)
select
  policyname,
  cmd,
  roles::text,
  qual,
  with_check
from pg_policies
where schemaname = 'public' and tablename = 'settlements'
order by policyname;

-- 7) Foreign keys on settlements
select
  tc.constraint_name,
  kcu.column_name as child_column,
  ccu.table_name as parent_table,
  ccu.column_name as parent_column
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name
  and tc.constraint_schema = kcu.constraint_schema
join information_schema.constraint_column_usage ccu
  on tc.constraint_name = ccu.constraint_name
  and tc.constraint_schema = ccu.constraint_schema
where tc.constraint_type = 'FOREIGN KEY'
  and tc.table_schema = 'public'
  and tc.table_name = 'settlements'
order by tc.constraint_name;

-- 8) split_balances columns (expect the 9 documented columns, no user_id)
select
  column_name,
  data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'split_balances'
order by ordinal_position;
