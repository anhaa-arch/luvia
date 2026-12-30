"use client";

import {
  normalizeInviteCode,
  safeDisplayName,
  type InvitePreviewResult,
} from "@/lib/invites/code";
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

/**
 * Idempotently ensures the authenticated user has a row in `luvia.profiles`
 * before couple creation, invite acceptance, or profile updates.
 * Uses auth.uid() via the user's JWT and never overwrites an existing name.
 */
export async function ensureProfile(fallbackDisplayName?: string): Promise<string> {
  const supabase = getSupabaseBrowser();
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth.user) throw new Error("not authenticated");

  const uid = auth.user.id;
  const metaName =
    typeof auth.user.user_metadata?.display_name === "string"
      ? auth.user.user_metadata.display_name
      : undefined;
  const displayName = safeDisplayName(fallbackDisplayName ?? metaName, auth.user.email);

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: uid, display_name: displayName }, { onConflict: "id", ignoreDuplicates: true });

  if (error) throw new Error(error.message);
  return uid;
}

/**
 * Fetches a safe, non-sensitive invitation preview from the server route.
 * Works for both logged-out and authenticated visitors and distinguishes
 * invalid, expired, accepted, declined, and full states.
 */
export async function fetchInvitePreview(rawCode: string): Promise<InvitePreviewResult> {
  const code = normalizeInviteCode(rawCode);
  if (!code) return { status: "invalid" };

  const res = await fetch(`/api/invites/preview?code=${encodeURIComponent(code)}`, {
    method: "GET",
    cache: "no-store",
  });

  if (res.ok) {
    return (await res.json()) as InvitePreviewResult;
  }

  // Fallback for environments where the server preview key is unavailable
  // (only possible for authenticated users via the existing RPC).
  if (res.status === 503) {
    try {
      const p = await invitePreview(code);
      if (!p) return { status: "invalid" };
      if (p.member_count >= 2) return { status: "full" };
      return {
        status: "valid",
        coupleName: p.couple_name,
        inviterName: p.inviter_name,
        memberCount: p.member_count,
        expiresAt: p.expires_at,
      };
    } catch {
      throw new Error("Unable to load invitation details right now.");
    }
  }

  throw new Error("Unable to load invitation details right now.");
}

/** Persist the onboarding character draft on the caller's profile row. */
export async function saveCharacterDraft(draft: unknown) {
  const supabase = getSupabaseBrowser();
  const uid = await ensureProfile();
  const { error } = await supabase
    .from("profiles")
    .update({ character_draft: draft })
    .eq("id", uid);
  if (error) throw new Error(error.message);
}
