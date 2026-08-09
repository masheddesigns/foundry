// Foundry environment helpers.
//
// The legacy code silently fell back to a hardcoded placeholder anon key and a
// dummy cookie store. That is gone: Foundry now REQUIRES real Supabase config
// and fails loudly when it is missing, so an unconfigured deployment can never
// masquerade as a working one.
//
// IMPORTANT: every value must be read through a STATIC `process.env.X`
// reference. Next.js only inlines static `process.env.NEXT_PUBLIC_*` accesses
// into client bundles at build time; dynamic lookups such as
// `process.env[name]` are never inlined, resolve to undefined in the browser,
// and throw at module scope — which crashed hydration on every page.

type EnvKey =
  | "NEXT_PUBLIC_SUPABASE_URL"
  | "NEXT_PUBLIC_SUPABASE_ANON_KEY"
  | "SUPABASE_SERVICE_ROLE_KEY";

const env: Record<EnvKey, string | undefined> = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
};

export function requireEnv(name: EnvKey): string {
  const value = env[name];
  if (!value || value.trim() === "" || value.includes("placeholder")) {
    throw new Error(
      `Missing environment variable: ${name}. Foundry cannot run without it. ` +
        `Copy .env.example to .env.local (local) or configure it on the host (Vercel).`
    );
  }
  return value.trim();
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseConfig(): SupabaseConfig {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  };
}
