import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder-project.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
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

export async function signInWithEmailOtp(email: string, redirectTo?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const callbackUrl = redirectTo ? `${origin}/auth/callback?next=${encodeURIComponent(redirectTo)}` : `${origin}/auth/callback`;

  return await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: callbackUrl,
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

export async function signOutUser() {
  try {
    await supabase.auth.signOut();
  } catch {
    // Ignore signout errors
  }
}
