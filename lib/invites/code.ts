/**
 * Shared invitation code utilities — isomorphic and secret-free.
 * Safe for both client components and server route handlers.
 */

export const PENDING_INVITE_STORAGE_KEY = "luvia-pending-invite-code";
export const LAST_INVITE_CODE_KEY = "luvia-last-invite-code";

const INVITE_CODE_REGEX = /^[A-Z0-9]{8}$/;

export type InvitePreviewStatus =
  | "valid"
  | "expired"
  | "accepted"
  | "declined"
  | "full"
  | "invalid";

export type InvitePreviewResult =
  | {
      status: "valid";
      coupleName: string;
      inviterName: string;
      memberCount: number;
      expiresAt: string;
    }
  | {
      status: Exclude<InvitePreviewStatus, "valid">;
    };

export type InviteErrorKind =
  | "invalid"
  | "expired"
  | "accepted"
  | "declined"
  | "full"
  | "already_in_couple"
  | "already_member"
  | "not_authenticated"
  | "not_initiator"
  | "no_couple"
  | "unknown";

export const INVITE_RECOVERY_COPY: Record<
  Exclude<InvitePreviewStatus, "valid">,
  { title: string; message: string }
> = {
  invalid: {
    title: "Invitation not found",
    message:
      "We couldn't find that invitation link. Double-check the URL with your partner or start your own world.",
  },
  expired: {
    title: "Invitation expired",
    message:
      "This invitation link has expired. Ask your partner to generate a fresh link and send it to you.",
  },
  accepted: {
    title: "Invitation already used",
    message:
      "This invitation link has already been accepted. Each LUVIA link can only be used once to keep your world private.",
  },
  declined: {
    title: "Invitation declined",
    message:
      "This invitation is no longer active. Ask your partner for a new link if you'd like to join them.",
  },
  full: {
    title: "This world is already full",
    message:
      "LUVIA worlds are private spaces for exactly two people, and this one already has both hearts inside.",
  },
};

/**
 * Normalizes and strictly validates an 8-character alphanumeric invite code.
 * Returns null for missing, oversized, or malformed inputs.
 */
export function normalizeInviteCode(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 64) return null;
  const cleaned = raw.trim().toUpperCase();
  if (!INVITE_CODE_REGEX.test(cleaned)) return null;
  return cleaned;
}

/** Builds a shareable invitation URL for the given origin and code. */
export function buildInviteUrl(origin: string, code: string): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/couple?code=${encodeURIComponent(code.trim().toUpperCase())}`;
}

/** Builds an auth route URL that preserves the invitation code. */
export function buildAuthInviteHref(path: "/login" | "/signup", code: string | null): string {
  if (!code) return path;
  return `${path}?code=${encodeURIComponent(code)}`;
}

/** Builds a safe display name matching profiles.display_name (1..24 chars). */
export function safeDisplayName(raw: string | null | undefined, email?: string | null): string {
  const candidate = (raw ?? "").trim() || (email ? email.split("@")[0]?.trim() ?? "" : "");
  const fallback = candidate.length > 0 ? candidate : "Player";
  return fallback.slice(0, 24);
}

/** Maps Postgres RPC error messages to stable UI error kinds. */
export function classifyInviteError(err: unknown): InviteErrorKind {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (msg.includes("already_in_couple")) return "already_in_couple";
  if (msg.includes("already_member")) return "already_member";
  if (msg.includes("couple_full")) return "full";
  if (msg.includes("invite_expired")) return "expired";
  if (msg.includes("invite_accepted")) return "accepted";
  if (msg.includes("invite_declined")) return "declined";
  if (msg.includes("invalid_code")) return "invalid";
  if (msg.includes("not authenticated")) return "not_authenticated";
  if (msg.includes("not_initiator")) return "not_initiator";
  if (msg.includes("no_couple")) return "no_couple";
  return "unknown";
}

export function friendlyInviteError(err: unknown): string {
  const kind = classifyInviteError(err);
  switch (kind) {
    case "already_in_couple":
      return "You're already part of another shared world.";
    case "already_member":
      return "This is your own world's invitation — share this link with your partner.";
    case "full":
      return INVITE_RECOVERY_COPY.full.message;
    case "expired":
      return INVITE_RECOVERY_COPY.expired.message;
    case "accepted":
      return INVITE_RECOVERY_COPY.accepted.message;
    case "declined":
      return INVITE_RECOVERY_COPY.declined.message;
    case "invalid":
      return INVITE_RECOVERY_COPY.invalid.message;
    case "not_authenticated":
      return "Please sign in to accept this invitation.";
    case "not_initiator":
      return "Only the world creator can generate invitations.";
    case "no_couple":
      return "Create your world first.";
    default:
      return err instanceof Error && err.message ? err.message : "Something went wrong.";
  }
}

export function getPendingInviteCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return normalizeInviteCode(window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function setPendingInviteCode(code: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeInviteCode(code);
    if (normalized) {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, normalized);
    } else {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}

export function clearPendingInviteCode(): void {
  setPendingInviteCode(null);
}

export function getLastInviteCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return normalizeInviteCode(window.sessionStorage.getItem(LAST_INVITE_CODE_KEY));
  } catch {
    return null;
  }
}

export function setLastInviteCode(code: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeInviteCode(code);
    if (normalized) {
      window.sessionStorage.setItem(LAST_INVITE_CODE_KEY, normalized);
    } else {
      window.sessionStorage.removeItem(LAST_INVITE_CODE_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}
