import type { CalendarEvent, CalendarIntegration, CalendarSyncStatus } from "@/types";
import { supabase } from "../supabase-client";
import { FoundryError, requireUuid, toFoundryError } from "./errors";
import { mapEvent } from "./mappers";
import { getCurrentUser } from "./auth";

// ─── Calendar events ─────────────────────────────────────────────────────────

export interface CreateCalendarEventInput {
  project_id?: string | null;
  task_id?: string | null;
  title: string;
  description?: string | null;
  start_at: string;
  end_at: string;
  timezone?: string;
  location?: string | null;
}

export async function getCalendarEvents(orgId: string): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from("calendar_events")
    .select("*")
    .eq("organization_id", requireUuid(orgId, "organization id"))
    .order("start_at", { ascending: true });
  if (error) throw toFoundryError(error, "Failed to load calendar events.");
  return (data ?? []).map(mapEvent);
}

export async function createCalendarEvent(orgId: string, input: CreateCalendarEventInput): Promise<CalendarEvent> {
  if (!input.title.trim()) throw new FoundryError("VALIDATION", "Event title is required.");
  if (!input.start_at || !input.end_at) throw new FoundryError("VALIDATION", "Start and end times are required.");
  if (new Date(input.end_at) <= new Date(input.start_at)) {
    throw new FoundryError("VALIDATION", "End time must be after start time.");
  }
  const caller = await getCurrentUser();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({
      organization_id: requireUuid(orgId, "organization id"),
      project_id: input.project_id ? requireUuid(input.project_id, "project id") : null,
      task_id: input.task_id ? requireUuid(input.task_id, "task id") : null,
      created_by: requireUuid(caller.id, "creator id"),
      title: input.title.trim(),
      description: input.description ?? null,
      start_at: input.start_at,
      end_at: input.end_at,
      timezone: input.timezone ?? "UTC",
      location: input.location ?? null,
    })
    .select("*")
    .single();
  if (error) throw toFoundryError(error, "Failed to create calendar event.");
  return mapEvent(data);
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  const { error } = await supabase
    .from("calendar_events")
    .delete()
    .eq("id", requireUuid(eventId, "event id"));
  if (error) throw toFoundryError(error, "Failed to delete calendar event.");
}

// ─── Calendar integration ────────────────────────────────────────────────────

export async function getCalendarIntegration(userId: string): Promise<CalendarIntegration | null> {
  const { data, error } = await supabase
    .from("calendar_integrations")
    .select("*")
    .eq("user_id", requireUuid(userId, "user id"))
    .maybeSingle();
  if (error) throw toFoundryError(error, "Failed to load calendar integration.");
  return (data as CalendarIntegration | null) ?? null;
}

export async function setCalendarIntegration(
  userId: string,
  state: Partial<Pick<CalendarIntegration, "is_connected" | "access_token" | "refresh_token" | "expires_at">>
): Promise<void> {
  const { error } = await supabase.from("calendar_integrations").upsert(
    {
      user_id: requireUuid(userId, "user id"),
      provider: "google",
      is_connected: state.is_connected ?? false,
      access_token: state.access_token ?? null,
      refresh_token: state.refresh_token ?? null,
      expires_at: state.expires_at ?? null,
    },
    { onConflict: "user_id" }
  );
  if (error) throw toFoundryError(error, "Failed to update calendar integration.");
}
