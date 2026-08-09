/**
 * Shared audit framework for Foundry verification scripts.
 *
 * Every check is a REAL assertion against the actual repository (source files,
 * supabase/schema.sql) or a pure in-memory computation. Nothing here fabricates
 * a PASS. Checks that require live Supabase credentials report NOT TESTED when
 * the environment cannot run them, and the process exits non-zero on any FAIL.
 */

import { readFileSync, existsSync, readdirSync, statSync } from "fs";
import { resolve, relative, join } from "path";

export type AuditStatus = "PASS" | "FAIL" | "WARNING" | "NOT TESTED";

export interface AuditResult {
  id: string;
  label: string;
  status: AuditStatus;
  detail: string;
}

export function liveCredentialsAvailable(): boolean {
  return !!(process.env.SUPABASE_URL && (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY));
}

export class Audit {
  results: AuditResult[] = [];
  private fileCache = new Map<string, string>();

  root(): string {
    return process.cwd();
  }

  resolvePath(rel: string): string {
    return resolve(this.root(), rel);
  }

  read(rel: string): string {
    const abs = this.resolvePath(rel);
    if (!existsSync(abs)) {
      throw new Error(`Missing file for audit: ${rel}`);
    }
    if (!this.fileCache.has(abs)) {
      this.fileCache.set(abs, readFileSync(abs, "utf8"));
    }
    return this.fileCache.get(abs)!;
  }

  readOptional(rel: string): string | null {
    const abs = this.resolvePath(rel);
    if (!existsSync(abs)) return null;
    if (!this.fileCache.has(abs)) {
      this.fileCache.set(abs, readFileSync(abs, "utf8"));
    }
    return this.fileCache.get(abs)!;
  }

  /** Recursively list files under a dir filtered by extension. */
  walk(relDir: string, exts: string[] = [".ts", ".tsx"]): string[] {
    const abs = this.resolvePath(relDir);
    if (!existsSync(abs)) return [];
    const out: string[] = [];
    const visit = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry);
        const st = statSync(p);
        if (st.isDirectory()) {
          if (entry === "node_modules" || entry.startsWith(".")) continue;
          visit(p);
        } else if (exts.includes(extOf(p))) {
          out.push(relative(this.root(), p));
        }
      }
    };
    visit(abs);
    return out.sort();
  }

  check(id: string, label: string, ok: boolean, detail: string) {
    this.results.push({ id, label, status: ok ? "PASS" : "FAIL", detail });
    return ok;
  }

  pass(id: string, label: string, detail: string) {
    this.results.push({ id, label, status: "PASS", detail });
  }

  fail(id: string, label: string, detail: string) {
    this.results.push({ id, label, status: "FAIL", detail });
  }

  warn(id: string, label: string, detail: string) {
    this.results.push({ id, label, status: "WARNING", detail });
  }

  notTested(id: string, label: string, detail: string) {
    this.results.push({ id, label, status: "NOT TESTED", detail });
  }

  finish(exitCode = 1) {
    const counts = { PASS: 0, FAIL: 0, WARNING: 0, "NOT TESTED": 0 };
    console.log("\n=================================================");
    for (const r of this.results) {
      counts[r.status]++;
      console.log(`\n[${r.status}] ${r.label}`);
      console.log(`  Detail: ${r.detail}`);
    }
    const pass = counts.PASS;
    const total = this.results.length;
    console.log("\n=================================================");
    console.log(`RESULT: ${pass}/${total} PASSED, ${counts.FAIL} FAILED, ${counts.WARNING} WARNING, ${counts["NOT TESTED"]} NOT TESTED`);
    console.log("=================================================");
    if (counts.FAIL > 0) {
      console.log("EXIT: non-zero (1) — one or more assertions failed.");
      process.exit(exitCode);
    }
    console.log("EXIT: zero (0) — no assertions failed.");
    process.exit(0);
  }
}

function extOf(p: string): string {
  const dot = p.lastIndexOf(".");
  return dot >= 0 ? p.slice(dot) : "";
}

/** Find any production file containing all the given substrings (content-level). */
export function filesContaining(audit: Audit, dir: string, needles: string[]): string[] {
  const files = audit.walk(dir);
  return files.filter((f) => {
    const content = audit.read(f);
    return needles.every((n) => content.includes(n));
  });
}

/** True if no file in `dir` contains any of the needles. */
export function noneContain(audit: Audit, dir: string, needles: string[]): boolean {
  const files = audit.walk(dir);
  for (const f of files) {
    const content = audit.read(f);
    if (needles.some((n) => content.includes(n))) {
      return false;
    }
  }
  return true;
}

/** Count occurrences of a needle across files in a dir. */
export function countOccurrences(audit: Audit, dir: string, needle: string): number {
  const files = audit.walk(dir);
  let n = 0;
  for (const f of files) {
    const content = audit.read(f);
    let idx = content.indexOf(needle);
    while (idx !== -1) {
      n++;
      idx = content.indexOf(needle, idx + needle.length);
    }
  }
  return n;
}
