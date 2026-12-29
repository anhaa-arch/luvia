"use client";

import { getSupabaseBrowser } from "./client";

/**
 * Typed wrappers around the security-definer RPCs in migration 0004.
 * All couple/membership mutations go through these — never trust
 * client-supplied couple ids (the functions derive them server-side).
 */

export interface InvitePreview {
  couple_name: string;
  inviter_name: string;
  member_count: number;
  expires_at: string;
}

export interface CoupleMember {
  profile_id: string;
  role: "initiator" | "partner";
  joined_at: string;
  display_name?: string;
  last_seen_at?: string | null;
}

export interface MyCouple {
  id: string;
  name: string;
  status: string;
  created_at: string;
}

export interface CoupleInvite {
  id: string;
  status: "pending" | "accepted" | "declined" | "expired";
  expires_at: string;
  created_at: string;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) {
    const msg = error.message ?? "request failed";
    // Surface our stable error codes to the UI.
    throw new Error(msg);
  }
  return data as T;
}

export const createCouple = (name?: string) => rpc<string>("create_couple", { p_name: name ?? null });
export const createInvite = () => rpc<string>("create_invite");
export const acceptInvite = (code: string) => rpc<string>("accept_invite", { p_code: code });
export const declineInvite = (code: string) => rpc<void>("decline_invite", { p_code: code });
export const invitePreview = (code: string) =>
  rpc<InvitePreview[] | null>("invite_preview", { p_code: code }).then((rows) => rows?.[0] ?? null);
export const touchLastSeen = () => rpc<void>("touch_last_seen");
export const ensureWorldBootstrapped = (coupleId: string) =>
  rpc<string>("ensure_world_bootstrapped", { p_couple_id: coupleId });

/** Persist the onboarding character draft on the caller's profile row. */
export async function saveCharacterDraft(draft: unknown) {
  const supabase = getSupabaseBrowser();
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("not authenticated");
  const { error } = await supabase
    .from("profiles")
    .update({ character_draft: draft })
    .eq("id", uid);
  if (error) throw new Error(error.message);
}
