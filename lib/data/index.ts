// ============================================================================
// lib/data — FOUNDRY DATA ACCESS LAYER (Supabase-only)
//
// Facade: every domain module is re-exported here so existing
// `import * as data from "@/lib/data"` and named imports keep working.
// New code may import from "@/lib/data/<domain>" directly.
//
// Domain layout: errors, mappers, auth, organizations, transactions,
// settlements, projects, tasks, events, catalog, workspace.
// ============================================================================

export * from "./errors";
export * from "./mappers";
export * from "./auth";
export * from "./organizations";
export * from "./transactions";
export * from "./settlements";
export * from "./projects";
export * from "./tasks";
export * from "./events";
export * from "./catalog";
export * from "./workspace";
