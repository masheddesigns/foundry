import type { User } from "@supabase/supabase-js";
import type { Profile } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";
import { mapProfile } from "./mappers";

// ─── Auth / session ──────────────────────────────────────────────────────────

export async function getCurrentUser(): Promise<User> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw toFoundryError(error);
  if (!data.user) {
    throw new FoundryError("UNAUTHENTICATED", "You are not signed in.");
  }
  return data.user;
}

export async function getSessionUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw toFoundryError(error);
  return data.session?.user ?? null;
}

export async function ensureProfile(user: User): Promise<Profile> {
  const { data: existing, error: selectError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (selectError) throw toFoundryError(selectError, "Failed to load your profile.");
  if (existing) return mapProfile(existing);

  const email = user.email ?? "";
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (email ? email.split("@")[0] : "New Founder");
  const avatar =
    user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`;

  const { data: inserted, error: insertError } = await supabase
    .from("profiles")
    .upsert({ id: user.id, name, email, avatar }, { onConflict: "id" })
    .select("*")
    .single();
  if (insertError) throw toFoundryError(insertError, "Failed to create your profile.");
  return mapProfile(inserted);
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", requireUuid(userId, "profile id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load profile.");
  return data ? mapProfile(data) : null;
}

export async function updateProfileName(userId: string, name: string): Promise<Profile> {
  const trimmed = name.trim();
  if (!trimmed) throw new FoundryError("VALIDATION", "Name cannot be empty.");
  const { data, error } = await supabase
    .from("profiles")
    .update({ name: trimmed })
    .eq("id", requireUuid(userId, "profile id"))
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to update your name.");
  return mapProfile(data);
}


export async function updateProfileUpi(userId: string, upiId: string): Promise<Profile> {
  const trimmed = (upiId || "").trim();
  const upiRe = /^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/;
  if (trimmed && !upiRe.test(trimmed)) {
    throw new FoundryError("VALIDATION", "Enter a valid UPI ID (e.g. name@okhdfc).");
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ upi_id: trimmed || null })
    .eq("id", requireUuid(userId, "profile id"))
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to update your UPI ID.");
  return mapProfile(data);
}
