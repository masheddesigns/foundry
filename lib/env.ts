// Foundry environment helpers.
//
// The legacy code silently fell back to a hardcoded placeholder anon key and a
// dummy cookie store. That is gone: Foundry now REQUIRES real Supabase config
// and fails loudly when it is missing, so an unconfigured deployment can never
// masquerade as a working one.

export function requireEnv(name: string): string {
  const value = process.env[name];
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
