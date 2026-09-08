
// ─── Typed errors ─────────────────────────────────────────────────────────────

export type FoundryErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "VALIDATION"
  | "NETWORK"
  | "DATABASE";

export class FoundryError extends Error {
  readonly code: FoundryErrorCode;

  constructor(code: FoundryErrorCode, message: string) {
    super(message);
    this.name = "FoundryError";
    this.code = code;
  }
}

export function toFoundryError(error: unknown, fallback = "Database error"): FoundryError {
  if (error instanceof FoundryError) return error;

  const err = error as { code?: string; message?: string; hint?: string } | null;
  const message = err?.message || fallback;

  if (message.includes("Failed to fetch") || message.includes("load failed") || message.includes("NetworkError")) {
    return new FoundryError("NETWORK", "Network error: could not reach Supabase. Check your connection.");
  }
  switch (err?.code) {
    case "PGRST116":
      return new FoundryError("NOT_FOUND", "No matching record found.");
    case "P0001":
      return new FoundryError("VALIDATION", message);
    case "42501":
      return new FoundryError("FORBIDDEN", message || "You don't have permission to do that.");
    case "23505":
      return new FoundryError("CONFLICT", message || "A record with the same key already exists.");
    default:
      return new FoundryError("DATABASE", message);
  }
}

export function requireUuid(value: string | null | undefined, label: string): string {
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!value || !uuidRe.test(value)) {
    throw new FoundryError("VALIDATION", `Invalid ${label}: expected a UUID, received "${value}".`);
  }
  return value;
}

export function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0) || 0;
}
