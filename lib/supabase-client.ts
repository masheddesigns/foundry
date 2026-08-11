// ============================================================================
// lib/supabase-client.ts — browser Supabase client + auth entry points
//
// There is no in-memory store here and no placeholder-key fallback. If the
// Supabase URL/anon key are not configured the client factory throws, so the
// app can never silently run against a fake backend. All data access happens
// in lib/data.ts; this file only exposes the client and auth helpers.
// ============================================================================

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./env";

const { url, anonKey } = getSupabaseConfig();

// Outside a browser (Node test harness, edge SSR) @supabase/ssr requires an
// explicit cookie store. A memory store keeps the client functional in those
// runtimes; the browser path keeps the default document.cookie storage.
const isBrowser = typeof window !== "undefined";
const memoryCookieStore = (() => {
  const cookies = new Map<string, string>();
  return {
    getAll: () =>
      Array.from(cookies.entries()).map(([name, value]) => ({ name, value })),
    setAll: (items: { name: string; value: string; options?: unknown }[]) => {
      for (const c of items) cookies.set(c.name, c.value);
    },
  };
})();

export const supabase = createBrowserClient(url, anonKey, isBrowser ? undefined : { cookies: memoryCookieStore });

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

// Best-effort profile resolve/upsert for the signed-in user. Prefer
// lib/data.ts `ensureProfile` in new code; this stays here so the auth pages
// do not need to import the data layer before sign-in is complete.
export async function resolveUserProfile(user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) {
  if (!user || !user.id) return null;

  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existingProfile) return existingProfile;

  const email = user.email || "";
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (email ? email.split("@")[0] : "New Founder");
  const avatar = user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`;

  const { data: insertedProfile, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: user.id, name, email, avatar }, { onConflict: "id" })
    .select()
    .single();

  if (insertError) throw insertError;
  return insertedProfile;
}

export async function signInWithGoogle(redirectTo?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const callbackUrl = redirectTo
    ? `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
    : `${origin}/auth/callback`;

  return await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl,
      queryParams: {
        prompt: "select_account",
      },
    },
  });
}

export async function signInWithGithub(redirectTo?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const callbackUrl = redirectTo
    ? `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`
    : `${origin}/auth/callback`;

  return await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: callbackUrl,
    },
  });
}

export async function signOutUser() {
  await supabase.auth.signOut({ scope: "global" }).catch(() => {});
  if (typeof window !== "undefined") {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith("sb-") || k.includes("supabase")) localStorage.removeItem(k);
    }
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith("sb-") || k.includes("supabase")) sessionStorage.removeItem(k);
    }
    document.cookie.split(";").forEach((c) => {
      const name = c.substring(0, c.indexOf("=") > -1 ? c.indexOf("=") : c.length).trim();
      ["/", "/auth", "/auth/v1", ""].forEach((p) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${p};`;
      });
    });
  }
}
