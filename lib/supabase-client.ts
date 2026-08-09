import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "https://lrdgbkdxnyaobhwdcabn.supabase.co").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxyZGdia2R4bnlhb2Jod2RjYWJuIiwicm9sZSI6ImFub24iLCJpYXQiOjE2NzI1MzExOTksImV4cCI6MjA4ODE2NzE5OX0.placeholder").trim();

const isBrowser = typeof window !== "undefined";
const dummyCookies: Record<string, string> = {};

export const supabase = isBrowser
  ? createBrowserClient(supabaseUrl, supabaseAnonKey)
  : createBrowserClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return Object.entries(dummyCookies).map(([name, value]) => ({ name, value }));
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            dummyCookies[name] = value;
          });
        },
      },
    });

export async function getCurrentSession() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data.session;
  } catch {
    return null;
  }
}

export async function resolveUserProfile(user: any) {
  if (!user || !user.id) return null;

  try {
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (existingProfile) return existingProfile;

    const email = user.email || "";
    const name = user.user_metadata?.full_name || user.user_metadata?.name || (email ? email.split("@")[0] : "New Founder");
    const avatar = user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`;

    const newProfile = {
      id: user.id,
      name,
      email,
      avatar,
      created_at: new Date().toISOString(),
    };

    const { data: insertedProfile } = await supabase
      .from("profiles")
      .insert(newProfile)
      .select()
      .single();

    return insertedProfile || newProfile;
  } catch {
    const email = user.email || "";
    return {
      id: user.id,
      name: user.user_metadata?.full_name || (email ? email.split("@")[0] : "New Founder"),
      email,
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`,
      created_at: new Date().toISOString(),
    };
  }
}

export async function signInWithEmailOtp(email: string) {
  return await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });
}

export async function verifyEmailOtp(email: string, token: string) {
  return await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
}

export async function signInWithGoogle(redirectTo?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const callbackUrl = redirectTo ? `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}` : `${origin}/auth/callback`;

  return await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl,
    },
  });
}

export async function signInWithGithub(redirectTo?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const callbackUrl = redirectTo ? `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}` : `${origin}/auth/callback`;

  return await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: callbackUrl,
    },
  });
}

export async function signOutUser() {
  try {
    if (typeof window !== "undefined") {
      // 1. Clear all user-scoped localStorage keys
      const keysToRemove = [
        "foundry-active-org-id",
        "foundry_selected_org_id",
        "foundry_current_user_profile",
        "foundry_profiles",
        "foundry_organizations",
        "foundry_org_members",
        "foundry_projects",
        "foundry_transactions",
        "foundry_tasks",
        "foundry_notes",
        "foundry_calendar_events",
        "foundry_account_mappings",
        "foundry_export_batches",
        "foundry_activity",
      ];
      keysToRemove.forEach((key) => localStorage.removeItem(key));

      // 2. Clear sessionStorage
      sessionStorage.clear();

      // 3. Delete PWA service worker caches
      if ("caches" in window) {
        caches.keys().then((names) => {
          names.forEach((name) => caches.delete(name));
        });
      }
    }
    await supabase.auth.signOut();
  } catch {
    // Ignore signout errors
  }
}
