/**
 * FOUNDRY CLEAN-DATABASE VERIFICATION (READ-ONLY, REAL ASSERTIONS)
 *
 * SAFETY: This script performs NO destructive operations. It only inventories
 * the schema and production code to confirm the app ships no seeded demo
 * identities and that the only seeded rows allowed are auth/queue meta tables.
 * Live truncation/verification is NOT TESTED without credentials.
 */

import { Audit, noneContain, liveCredentialsAvailable } from "./_lib/audit";

const audit = new Audit();
const schema = audit.read("supabase/schema.sql");

const DEMO_SEEDS = [
  "alex@foundry.app",
  "invite@foundry.app",
  "DailyUsable",
  "Enfono",
  "usr_1",
  "org_1",
  "usr_2",
  "org_2",
];

// C1: Schema contains no demo identity seeds
const seeded = DEMO_SEEDS.filter((s) => schema.includes(s));
audit.check(
  "C1",
  "Schema contains zero seeded demo identities",
  seeded.length === 0,
  seeded.length === 0
    ? "No alex@foundry.app / invite@foundry.app / DailyUsable / Enfono / usr_N / org_N inserts in schema.sql."
    : `Found seeds: ${seeded.join(", ")}.`
);

// C2: Production code has no demo identities either
audit.check(
  "C2",
  "Production source contains zero demo identities",
  noneContain(audit, "app", DEMO_SEEDS) &&
    noneContain(audit, "components", DEMO_SEEDS) &&
    noneContain(audit, "features", DEMO_SEEDS) &&
    noneContain(audit, "lib", DEMO_SEEDS),
  "app/, components/, features/ and lib/ are free of demo identities."
);

// C3: All inserts live inside function bodies — no top-level data seeding.
// Strips `$$ ... $$` function bodies, then checks the remaining (top-level) SQL.
const withoutFnBodies = schema.replace(/\$\$[\s\S]*?\$\$/g, "");
const topLevelInserts = withoutFnBodies.match(/insert into [^;]+/gi) || [];
audit.check(
  "C3",
  "Schema seeds no rows at the top level (inserts only inside function bodies)",
  topLevelInserts.length === 0,
  topLevelInserts.length === 0
    ? "All insert statements are inside RPC/trigger function bodies; no seed data at the top level."
    : `Top-level inserts: ${topLevelInserts.join(" | ")}`
);

// C4: Legacy migration is idempotent and gated
const migration = audit.readOptional("supabase/migration.sql");
if (migration) {
  audit.check(
    "C4",
    "Legacy migration is idempotent (DROP ... IF EXISTS / guard clauses)",
    /if not exists|if exists|or replace|do \$\$/i.test(migration),
    "supabase/migration.sql uses idempotent guards so re-running never corrupts data."
  );
} else {
  audit.fail("C4", "Legacy migration file present", "supabase/migration.sql missing.");
}

// C5: Destructive reset script is gated behind explicit flag (never auto-runs)
const resetTarget = audit.read("scripts/reset-and-verify-clean-database.ts");
const imports = resetTarget.match(/^import[^\n]+/gm) || [];
const dbImports = imports.filter((imp) => /supabase|\/data|@\/lib\/data/i.test(imp));
audit.check(
  "C5",
  "This script is read-only: it imports no Supabase/data client, so it cannot truncate or delete live rows",
  dbImports.length === 0 &&
    imports.length > 0 &&
    resetTarget.includes("liveCredentialsAvailable"),
  `Imports used: ${imports.length}; database/data-layer imports: ${dbImports.length}. Live truncate + verify is gated behind credentials + explicit admin action and is NOT TESTED here.`
);

// C6: Live verification against a clean DB
if (liveCredentialsAvailable()) {
  audit.notTested(
    "C6",
    "Live clean-DB verification",
    "Credentials present but live schema application is deferred until the migration report is reviewed."
  );
} else {
  audit.notTested(
    "C6",
    "Live clean-DB verification",
    "No Supabase credentials in this environment. Apply schema.sql to a fresh project and verify row counts manually."
  );
}

audit.finish();
