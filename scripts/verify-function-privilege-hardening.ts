/**
 * Foundry — SECURITY DEFINER / function-privilege verification.
 *
 * Part A (static): asserts the explicit privilege model in supabase/schema.sql
 *   and supabase/migrations/20260810_final_security_definer_api_boundary.sql:
 *   all 10 privileged functions are SECURITY INVOKER wrappers in `public` that
 *   delegate to SECURITY DEFINER implementations in the private `internal`
 *   schema; the RLS helpers live in `internal`; the grant model is explicit
 *   (no blanket grants); anon can only reach get_invite_by_token.
 * Part B (functional): boots a throwaway local PostgreSQL database, applies
 *   schema.sql + BOTH migrations, seeds two orgs, and executes security
 *   scenarios as `anon` / `authenticated` with JWT sub claims.
 *
 * A scenario only reports PASS when psql actually executed it and the output
 * matched. If psql / a local server is unavailable, Part B reports NOT TESTED.
 *
 * Run: npx tsx scripts/verify-function-privilege-hardening.ts
 */
import { execFileSync, spawnSync } from "child_process";
import { existsSync, writeFileSync, mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { Audit, liveCredentialsAvailable } from "./_lib/audit";

const audit = new Audit();

// ---------------------------------------------------------------------------
// Part A — static assertions
// ---------------------------------------------------------------------------
const schema = audit.read("supabase/schema.sql");
const moveMigration = audit.read("supabase/migrations/20260810_move_rls_helpers_internal_schema.sql");
const finalMigration = audit.read("supabase/migrations/20260810_final_security_definer_api_boundary.sql");
const dataSrc = audit.read("lib/data.ts");
const joinPage = audit.read("app/(auth)/join/page.tsx");

const rpcFunctions = [
  "create_organization_with_owner",
  "update_organization",
  "delete_organization",
  "update_org_member_role",
  "remove_org_member",
  "leave_organization",
  "create_organization_invite",
  "get_invite_by_token",
  "accept_organization_invite",
  "revoke_organization_invite",
];

const helpers = ["is_org_member", "is_org_admin", "is_org_viewer", "get_user_org_role"];

// A1: no blanket `grant all ... on all functions ... to authenticated`
audit.check(
  "A1",
  "No blanket function grant in schema.sql",
  !schema.includes("on all functions in schema public to authenticated"),
  "schema.sql must use an explicit per-function grant model (no `grant all on all functions`)."
);

// A2: every application rpc() in lib/data.ts is granted to authenticated on
// BOTH the public wrapper and the internal implementation (wrapper -> impl
// delegation requires the caller to hold EXECUTE on the internal function —
// verified empirically on PG16).
for (const fn of rpcFunctions) {
  const wrapperGranted = schema.includes(`grant execute on function public.${fn}(`) &&
    finalMigration.includes(`grant execute on function public.${fn}(`);
  const implGranted = schema.includes(`grant execute on function internal.${fn}(`) &&
    finalMigration.includes(`grant execute on function internal.${fn}(`);
  audit.check(
    `A2-${fn}`,
    `${fn} granted to authenticated (public wrapper + internal impl, schema + final migration)`,
    wrapperGranted && implGranted,
    "App calls this via supabase.rpc() (public wrapper); the DEFINER impl must also be executable by the caller."
  );
}

// A3: internal trigger functions are not API-callable
audit.check(
  "A3",
  "handle_new_user / set_updated_at revoked from anon, authenticated, public",
  ["handle_new_user", "set_updated_at"].every((f) =>
    schema.includes(`revoke all on function public.${f}() from public, anon, authenticated`)
  ) && ["handle_new_user", "set_updated_at"].every((f) =>
    finalMigration.includes(`revoke all on function public.${f}() from public, anon, authenticated`)
  ),
  "Triggers invoke these without EXECUTE privileges; no API role should execute them."
);

// A4: set_updated_at is SECURITY INVOKER
const setUpdatedBlock = schema.match(/create or replace function public\.set_updated_at\(\)[\s\S]*?\$\$;/);
audit.check(
  "A4",
  "set_updated_at converted to SECURITY INVOKER",
  !!setUpdatedBlock && /security invoker/.test(setUpdatedBlock[0]) && !/security definer/.test(setUpdatedBlock[0]),
  "set_updated_at only assigns new.updated_at; SECURITY DEFINER is unnecessary."
);

// A5: every SECURITY DEFINER function locks search_path to ''. Definer set:
// 10 internal implementations + 4 internal RLS helpers + handle_new_user = 15.
const fnBlocks = schema.match(/create or replace function (?:public|internal)\.\w+\([\s\S]*?\$\$;/g) || [];
const definerBlocks = fnBlocks.filter((b) => /security definer/.test(b));
const definerNames = definerBlocks.map((b) => (b.match(/(?:public|internal)\.(\w+)\(/) || [])[1]);
audit.check(
  "A5",
  "All 15 SECURITY DEFINER functions (10 impls + 4 helpers + handle_new_user) lock search_path = ''",
  definerBlocks.length === 15 &&
    definerBlocks.every((b) => /set search_path = ''/.test(b)) &&
    !definerBlocks.some((b) => /set_updated_at/.test(b)),
  `Locked search_path on ${definerBlocks.length} SECURITY DEFINER functions (${definerNames.join(", ")}).`
);

// A5b: the 10 public API functions are SECURITY INVOKER wrappers (not definer)
const invokerBlocks = fnBlocks.filter((b) => /security invoker/.test(b));
const publicWrapperNames = invokerBlocks
  .map((b) => (b.match(/public\.(\w+)\(/) || [])[1])
  .filter((n) => n !== "set_updated_at");
audit.check(
  "A5b",
  "The 10 public API functions are SECURITY INVOKER wrappers",
  publicWrapperNames.length === 10 &&
    publicWrapperNames.every((n) => rpcFunctions.includes(n)) &&
    invokerBlocks.every((b) => !/security definer/.test(b)),
  `SECURITY INVOKER public functions: ${publicWrapperNames.join(", ")}. The privileged logic must live in the internal DEFINER impls.`
);

// A5c: every public wrapper delegates to its internal implementation
audit.check(
  "A5c",
  "Each public wrapper delegates via select internal.<fn>(...)",
  rpcFunctions.every((fn) => new RegExp(`public\\.${fn}\\([\\s\\S]*?\\$\\$\\s*\\n\\s*select internal\\.${fn}\\(`).test(schema)),
  "Wrappers must be thin delegates — no logic, no duplicated checks."
);

// A6: get_invite_by_token is the only function granted to anon — on BOTH the
// public wrapper (the join page calls it pre-auth) and the internal impl (the
// wrapper delegates as the caller, so anon needs EXECUTE there too).
audit.check(
  "A6",
  "Only get_invite_by_token is executable by anon (public wrapper + internal impl)",
  (schema.match(/grant execute on function (?:public|internal)\.\w+\([^)]*\) to anon/g) || []).length === 2 &&
    schema.includes("grant execute on function public.get_invite_by_token(uuid) to anon, authenticated") &&
    schema.includes("grant execute on function internal.get_invite_by_token(uuid) to anon, authenticated") &&
    finalMigration.includes("grant execute on function public.get_invite_by_token(uuid) to anon, authenticated") &&
    finalMigration.includes("grant execute on function internal.get_invite_by_token(uuid) to anon, authenticated"),
  "The join page calls getInviteByToken before Google sign-in (join/page.tsx), so this read-only lookup is the sole anon surface."
);

// A7: NULL-safe role gate fixes live in the final migration's implementations
audit.check(
  "A7",
  "Final migration implementations use NULL-safe role gates",
  finalMigration.includes("caller_role is null or caller_role not in") &&
    /coalesce\(internal\.get_user_org_role\([^)]*\), ''\) (?:!=|not in)/.test(finalMigration) &&
    schema.includes("caller_role is null or caller_role not in"),
  "get_user_org_role() returns NULL for non-members; `IF NULL` is false in plpgsql, so the old guards were bypassable."
);

// A8: privileged wrappers AND implementations revoked from anon + public
const privileged = ["create_organization_with_owner", "create_organization_invite", "accept_organization_invite",
  "delete_organization", "remove_org_member", "update_organization", "update_org_member_role",
  "revoke_organization_invite"];
audit.check(
  "A8",
  "Privileged public wrappers + internal impls revoked from anon/public in schema + final migration",
  privileged.every((f) =>
    schema.includes(`revoke all on function public.${f}(`) &&
    schema.includes(`revoke all on function internal.${f}(`) &&
    finalMigration.includes(`revoke all on function public.${f}(`) &&
    finalMigration.includes(`revoke all on function internal.${f}(`)
  ),
  "All organization-management functions are authenticated-only at both layers."
);

// A9: RLS helpers are defined in the private `internal` schema
audit.check(
  "A9",
  "RLS helpers live in internal schema (schema.sql + move migration)",
  helpers.every((h) => schema.includes(`create or replace function internal.${h}(`)) &&
    helpers.every((h) => moveMigration.includes(`create or replace function internal.${h}(`)),
  "is_org_member/is_org_admin/is_org_viewer/get_user_org_role must not be in a PostgREST-exposed schema."
);

// A10: no public-schema helper functions remain anywhere
audit.check(
  "A10",
  "No public.* RLS helpers in schema, and move migration drops them",
  helpers.every((h) => !schema.includes(`create or replace function public.${h}(`)) &&
    !schema.includes("public.is_org_member(") &&
    !schema.includes("public.is_org_admin(") &&
    !schema.includes("public.is_org_viewer(") &&
    !schema.includes("public.get_user_org_role(") &&
    helpers.every((h) => moveMigration.includes(`drop function if exists public.${h}(uuid)`)),
  "Schema and policies reference internal.* exclusively; the move migration drops the legacy public helpers."
);

// A11: every RLS policy reference now points at internal helpers
audit.check(
  "A11",
  "RLS policies reference internal helpers (>= 30 references, no public.* refs)",
  (schema.match(/internal\.is_org_member\(/g) || []).length >= 30 &&
    !/public\.is_org_(member|admin|viewer)\(|public\.get_user_org_role\(/.test(schema),
  "All policy expressions (profiles..settlements) must use internal.is_org_* / internal.get_user_org_role."
);

// A12: internal.get_user_org_role has NO grants; internal helpers never anon
audit.check(
  "A12",
  "get_user_org_role unexecutable by any API role; no anon grant on internal helpers",
  !schema.includes("grant execute on function internal.get_user_org_role(") &&
    !finalMigration.includes("grant execute on function internal.get_user_org_role(") &&
    (schema.match(/grant execute on function internal\.\w+\([^)]*\) to anon/g) || []).length === 1 &&
    schema.includes("grant execute on function internal.get_invite_by_token(uuid) to anon, authenticated"),
  "get_user_org_role is only reachable from inside SECURITY DEFINER functions (owner context)."
);

// A13: internal schema is locked down — PUBLIC/anon revoked, USAGE granted to
// authenticated (RLS helpers) and anon (get_invite_by_token wrapper delegation
// only; anon EXECUTE stays scoped to that one function).
audit.check(
  "A13",
  "internal schema: revoked from public/anon, usage granted to authenticated + anon (schema + final migration)",
  schema.includes("revoke all on schema internal from public, anon") &&
    schema.includes("grant usage on schema internal to authenticated") &&
    schema.includes("grant usage on schema internal to anon") &&
    finalMigration.includes("revoke all on schema internal from public, anon") &&
    finalMigration.includes("grant usage on schema internal to authenticated") &&
    finalMigration.includes("grant usage on schema internal to anon"),
  "authenticated USAGE is required for RLS policy expressions; anon USAGE is required so the INVOKER wrapper can delegate get_invite_by_token as anon."
);

// ---------------------------------------------------------------------------
// Part B — functional local-PostgreSQL verification
// ---------------------------------------------------------------------------
const psqlBin = spawnSync("which", ["psql"], { encoding: "utf8" }).status === 0 ? "psql" : null;
const pgReady = psqlBin
  ? spawnSync("psql", ["-h", "/tmp", "-U", process.env.USER || "", "-d", "postgres", "-tA", "-c", "select 1"], { encoding: "utf8" }).status === 0
  : false;

if (!psqlBin || !pgReady) {
  audit.notTested("B1", "Local PostgreSQL functional suite",
    "psql and/or a local server on /tmp:5432 is required. Re-run where PostgreSQL is available.");
  audit.finish();
}

const DB = "foundry_harden_verify";
const REPO = audit.root();
const PSQL = ["-h", "/tmp", "-U", process.env.USER || "", "-d", DB];

function psqlRun(sql: string, opts: { db?: string } = {}): { out: string; err: string; code: number } {
  const args = [...PSQL];
  if (opts.db) args[5] = opts.db;
  const res = spawnSync(psqlBin!, [...args, "-tA", "-v", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" });
  return { out: (res.stdout || "").trim(), err: (res.stderr || "").trim(), code: res.status ?? -1 };
}

function psqlFile(file: string, db: string = DB): { out: string; err: string; code: number } {
  const res = spawnSync(psqlBin!, ["-h", "/tmp", "-U", process.env.USER || "", "-d", db, "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8" });
  return { out: (res.stdout || "").trim(), err: (res.stderr || "").trim(), code: res.status ?? -1 };
}

// --- bootstrap a fresh database ---
psqlRun("drop database if exists " + DB + " with (force);", { db: "postgres" });
psqlRun("create database " + DB + ";", { db: "postgres" });

const tmp = mkdtempSync(join(tmpdir(), "foundry-harden-"));
const preamble = join(tmp, "preamble.sql");
writeFileSync(preamble, `
create schema if not exists auth;
create table auth.users (id uuid primary key, email text not null default '', raw_user_meta_data jsonb not null default '{}');
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
`);

const schemaFile = join(REPO, "supabase/schema.sql");
const moveMigrationFile = join(REPO, "supabase/migrations/20260810_move_rls_helpers_internal_schema.sql");
const finalMigrationFile = join(REPO, "supabase/migrations/20260810_final_security_definer_api_boundary.sql");
const hasSchema = existsSync(schemaFile) && existsSync(moveMigrationFile) && existsSync(finalMigrationFile);

const apply = (label: string, file: string) => {
  const r = psqlFile(file);
  if (r.code !== 0) {
    audit.fail(label, `${label} failed`, r.err || r.out);
    return false;
  }
  audit.pass(label, `${label} applied cleanly`, "No errors; ON_ERROR_STOP=1.");
  return true;
};

let booted = false;
if (hasSchema) {
  booted =
    psqlFile(preamble).code === 0 &&
    apply("B2", schemaFile) &&
    apply("B3", moveMigrationFile) &&
    apply("B3b", finalMigrationFile);
} else {
  audit.fail("B2", "Cannot apply schema", "supabase/schema.sql or a migration is missing.");
}

// --- seed two orgs + an invite ---
if (booted) {
  const seed = `
  insert into auth.users (id, email, raw_user_meta_data) values
    ('11111111-1111-1111-1111-111111111111','alice@t.dev','{"full_name":"Alice"}'),
    ('22222222-2222-2222-2222-222222222222','bob@t.dev','{"full_name":"Bob"}'),
    ('33333333-3333-3333-3333-333333333333','carol@t.dev','{"full_name":"Carol"}'),
    ('44444444-4444-4444-4444-444444444444','dave@t.dev','{"full_name":"Dave"}');
  insert into public.organizations (id, name, slug, created_by) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Org A','org-a','11111111-1111-1111-1111-111111111111'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','Org B','org-b','44444444-4444-4444-4444-444444444444');
  insert into public.organization_members (id, organization_id, user_id, role, status) values
    ('aaaaaaaa-0000-0000-0000-000000000001','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','11111111-1111-1111-1111-111111111111','owner','active'),
    ('aaaaaaaa-0000-0000-0000-000000000002','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','22222222-2222-2222-2222-222222222222','member','active'),
    ('aaaaaaaa-0000-0000-0000-000000000003','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','33333333-3333-3333-3333-333333333333','viewer','active'),
    ('bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','44444444-4444-4444-4444-444444444444','owner','active');
  insert into public.projects (id, organization_id, name) values
    ('cccccccc-0000-0000-0000-000000000001','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Project A'),
    ('cccccccc-0000-0000-0000-000000000002','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','Project B');
  insert into public.organization_invites (id, organization_id, email, role, token) values
    ('eeeeeeee-0000-0000-0000-000000000001','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','bob@t.dev','member','11111111-2222-3333-4444-555555555555');
  `;
  booted = psqlRun(seed).code === 0;
}

// --- run the scenarios ---
interface Scenario {
  id: string;
  label: string;
  as: "anon" | "auth" | "owner";
  sub?: string;
  sql: string;
  expect: string | RegExp;
  invert?: boolean;
}

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const DAVE = "44444444-4444-4444-4444-444444444444";
const ORG_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TOKEN = "11111111-2222-3333-4444-555555555555";

const scenarios: Scenario[] = [
  // --- anon is blocked at the wrapper (privilege) layer ---
  { id: "1", label: "anon cannot call organization creation", as: "anon", sql: "select public.create_organization_with_owner('Hack');", expect: "permission denied" },
  { id: "2", label: "anon cannot create invites", as: "anon", sql: `select public.create_organization_invite('${ORG_A}','x@x.com','member');`, expect: "permission denied" },
  { id: "3", label: "anon cannot accept privileged invite mutation", as: "anon", sql: `select public.accept_organization_invite('${TOKEN}');`, expect: "permission denied" },
  { id: "4", label: "anon cannot delete organizations", as: "anon", sql: `select public.delete_organization('${ORG_A}');`, expect: "permission denied" },
  { id: "5", label: "anon cannot remove members", as: "anon", sql: `select public.remove_org_member('${ORG_A}','${BOB}');`, expect: "permission denied" },
  { id: "6", label: "anon cannot modify organization settings", as: "anon", sql: `select public.update_organization('${ORG_A}','Renamed');`, expect: "permission denied" },
  { id: "15", label: "anon cannot reach privileged internal impl directly", as: "anon", sql: `select internal.delete_organization('${ORG_A}');`, expect: "permission denied" },
  // --- the sole anon surface: pre-auth invite preview ---
  { id: "16", label: "anon can preview invite via public wrapper (join page)", as: "anon", sql: `select public.get_invite_by_token('${TOKEN}');`, expect: /organization_name/ },
  // --- authenticated behavior through the public wrappers (wrapper -> impl delegation) ---
  { id: "7", label: "authenticated owner can create organization", as: "auth", sub: ALICE, sql: "select public.create_organization_with_owner('Alice Org');", expect: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/ },
  { id: "8", label: "authenticated owner/admin can create invite", as: "auth", sub: ALICE, sql: `select public.create_organization_invite('${ORG_A}','new@t.dev','member');`, expect: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/ },
  { id: "9", label: "authenticated invited user can accept invite", as: "auth", sub: BOB, sql: `select public.accept_organization_invite('${TOKEN}');`, expect: '"success" : true' },
  { id: "10", label: "unauthorized authenticated user cannot manipulate another organization", as: "auth", sub: DAVE, sql: `select public.delete_organization('${ORG_A}');`, expect: "Only the organization owner" },
  { id: "11", label: "authenticated member cannot escalate role", as: "auth", sub: BOB, sql: `select public.update_org_member_role('${ORG_A}','${BOB}','owner');`, expect: "Only owners and admins" },
  { id: "11b", label: "non-member cannot create invite in another org", as: "auth", sub: DAVE, sql: `select public.create_organization_invite('${ORG_A}','x@x.com','member');`, expect: "Only owners and admins" },
  { id: "11c", label: "non-member cannot update another org", as: "auth", sub: DAVE, sql: `select public.update_organization('${ORG_A}','Hacked');`, expect: "Only owners and admins" },
  { id: "11d", label: "non-member cannot change roles in another org", as: "auth", sub: DAVE, sql: `select public.update_org_member_role('${ORG_A}','${BOB}','owner');`, expect: "Only owners and admins" },
  { id: "11e", label: "non-member cannot revoke another org's invite", as: "auth", sub: DAVE, sql: `select public.revoke_organization_invite('${TOKEN}');`, expect: "Only owners and admins" },
  { id: "12", label: "RLS still works (org-scoped reads)", as: "auth", sub: DAVE, sql: "select count(*) from public.projects;", expect: "1" },
  { id: "13", label: "auth.users trigger still creates profile", as: "owner", sql: "insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-000000000000','zed@t.dev','{\"full_name\":\"Zed\"}'); select 'profiles=' || count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000000';", expect: "profiles=1" },
  { id: "14", label: "updated_at triggers still work", as: "owner", sql: "update public.projects set name='Renamed A' where id='cccccccc-0000-0000-0000-000000000001'; select (updated_at > '2000-01-01') from public.projects where id='cccccccc-0000-0000-0000-000000000001';", expect: "t" },
  // --- internal implementations are directly reachable by authenticated (delegation), and gated ---
  { id: "17", label: "authenticated can reach internal impl directly (delegation requirement)", as: "auth", sub: BOB, sql: `select internal.update_org_member_role('${ORG_A}','${BOB}','owner');`, expect: "Only owners and admins" },
  { id: "18", label: "authenticated non-member blocked by internal impl role gate", as: "auth", sub: DAVE, sql: `select internal.delete_organization('${ORG_A}');`, expect: "Only the organization owner" },
  { id: "19", label: "authenticated can call internal.get_invite_by_token", as: "auth", sub: BOB, sql: `select internal.get_invite_by_token('${TOKEN}');`, expect: /organization_name/ },
];

if (booted) {
  for (const s of scenarios) {
    let cmd = "";
    if (s.as === "anon") {
      cmd = `set role anon; ${s.sql}`;
    } else if (s.as === "owner") {
      cmd = s.sql;
    } else {
      cmd = `set role authenticated; set request.jwt.claim.sub = '${s.sub}'; ${s.sql}`;
    }
    const r = psqlRun(cmd);
    const combined = `${r.out}\n${r.err}`;
    const lastLine = r.out.split("\n").map((l) => l.trim()).filter(Boolean).slice(-1)[0] || "";
    let matched = s.expect instanceof RegExp ? s.expect.test(lastLine) : combined.includes(s.expect);
    if (s.invert) matched = !matched;
    audit.check(
      `B4-${s.id}`,
      s.label,
      matched,
      matched
        ? `Observed: ${r.out.split("\n").slice(-2).join(" | ")}`
        : `Expected ${String(s.expect)}${s.invert ? " (negated)" : ""} but got: ${combined.slice(0, 300)}`
    );
  }

  // B5: exactly one anon-executable SECURITY DEFINER function
  // (internal.get_invite_by_token), across BOTH schemas.
  const priv = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','internal') and p.prokind='f' and p.prosecdef
      and has_function_privilege('anon', p.oid, 'EXECUTE');`);
  audit.check(
    "B5",
    "Exactly one anon-executable SECURITY DEFINER function (internal.get_invite_by_token)",
    priv.out === "1",
    `Count of anon-executable definer functions: ${priv.out} (want 1).`
  );

  // B6: set_updated_at is no longer SECURITY DEFINER
  const setUpdated = psqlRun(`
    select prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='public' and p.proname='set_updated_at' and p.prokind='f';`);
  audit.check(
    "B6",
    "set_updated_at is no longer SECURITY DEFINER",
    setUpdated.out === "f",
    `set_updated_at prosecdef = ${setUpdated.out} (want f).`
  );

  // B7: the 4 helpers live in internal, 0 remain in public
  const helperSchemas = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='public' and p.prokind='f'
      and p.proname in ('is_org_member','is_org_admin','is_org_viewer','get_user_org_role');`);
  const internalHelpers = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='internal' and p.prokind='f'
      and p.proname in ('is_org_member','is_org_admin','is_org_viewer','get_user_org_role');`);
  audit.check(
    "B7",
    "Helpers moved out of public; all 4 exist in internal",
    helperSchemas.out === "0" && internalHelpers.out === "4",
    `public helper count = ${helperSchemas.out} (want 0); internal helper count = ${internalHelpers.out} (want 4).`
  );

  // B8: anon cannot even reach the internal schema (no USAGE, no EXECUTE)
  const anonInternal = psqlRun(`set role anon; select internal.is_org_member('${ORG_A}');`);
  audit.check(
    "B8",
    "anon cannot call internal helpers (permission denied)",
    /permission denied/.test(`${anonInternal.out}\n${anonInternal.err}`),
    `Observed: ${(anonInternal.out + " " + anonInternal.err).slice(0, 300)}`
  );

  // B9: authenticated cannot call internal.get_user_org_role directly (no grant)
  const authRole = psqlRun(`set role authenticated; set request.jwt.claim.sub = '${ALICE}'; select internal.get_user_org_role('${ORG_A}');`);
  audit.check(
    "B9",
    "authenticated cannot invoke internal.get_user_org_role (owner-only helper)",
    /permission denied/.test(`${authRole.out}\n${authRole.err}`),
    `Observed: ${(authRole.out + " " + authRole.err).slice(0, 300)}`
  );

  // B10: authenticated CAN invoke internal.is_org_member — required for RLS
  // policy evaluation (verified empirically: policies run as the caller role).
  const authMember = psqlRun(`set role authenticated; set request.jwt.claim.sub = '${ALICE}'; select internal.is_org_member('${ORG_A}');`);
  const authMemberLast = authMember.out.split("\n").map((l) => l.trim()).filter(Boolean).slice(-1)[0] || "";
  audit.check(
    "B10",
    "authenticated can evaluate internal.is_org_member in RLS context",
    authMemberLast === "t",
    `Observed: ${(authMember.out + " " + authMember.err).slice(0, 300)}`
  );

  // B11: the wrapper/impl prosecdef matrix — 10 pairs, public = invoker (f),
  // internal = definer (t).
  const implDefiner = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='internal' and p.prokind='f' and p.prosecdef
      and p.proname in ('create_organization_with_owner','create_organization_invite',
        'get_invite_by_token','accept_organization_invite','revoke_organization_invite',
        'update_org_member_role','remove_org_member','leave_organization',
        'delete_organization','update_organization');`);
  const wrapperInvoker = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname='public' and p.prokind='f' and not p.prosecdef
      and p.proname in ('create_organization_with_owner','create_organization_invite',
        'get_invite_by_token','accept_organization_invite','revoke_organization_invite',
        'update_org_member_role','remove_org_member','leave_organization',
        'delete_organization','update_organization');`);
  audit.check(
    "B11",
    "Matrix: 10 internal impls SECURITY DEFINER, 10 public wrappers SECURITY INVOKER",
    implDefiner.out === "10" && wrapperInvoker.out === "10",
    `internal definer = ${implDefiner.out} (want 10); public invoker = ${wrapperInvoker.out} (want 10).`
  );

  // B12: PUBLIC pseudo-role has no EXECUTE on any wrapper or impl (proacl has
  // no PUBLIC entry / is non-null). get_invite_by_token still only anon+auth.
  const publicExec = psqlRun(`
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','internal') and p.prokind='f'
      and (p.proacl is null or p.proacl::text ~ '^\\{=');`);
  audit.check(
    "B12",
    "PUBLIC pseudo-role has no EXECUTE on any wrapper or impl",
    publicExec.out === "0",
    `Functions still executable by PUBLIC (default proacl or explicit): ${publicExec.out} (want 0).`
  );

  // Cleanup
  rmSync(tmp, { recursive: true, force: true });
  psqlRun("drop database if exists " + DB + " with (force);", { db: "postgres" });
} else {
  audit.notTested("B4", "Functional security scenarios", "Database bootstrap failed; scenarios not executed.");
}

// Live-credentials note (production linter verification is a dashboard action)
if (liveCredentialsAvailable()) {
  audit.notTested("B13", "Live Supabase linter check",
    "Credentials are present; run supabase/diagnostic-function-privileges.sql in the SQL Editor for the authoritative linter state.");
} else {
  audit.notTested("B13", "Live Supabase linter check",
    "No SUPABASE_URL in env; production linter must be re-run in the Supabase Dashboard after applying the migration.");
}

audit.finish();
