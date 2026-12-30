import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { normalizeInviteCode, type InvitePreviewResult } from "@/lib/invites/code";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

function hashInviteCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase(), "utf8").digest("hex");
}

function respond(body: InvitePreviewResult, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * GET /api/invites/preview?code=XXXXXXXX
 *
 * Server-side invitation preview for both logged-out and authenticated users.
 * Looks up invitations strictly by SHA-256 hash using the server-only admin
 * client and returns minimal non-sensitive preview metadata — never couple_id,
 * inviter_id, emails, or code hashes.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = normalizeInviteCode(searchParams.get("code"));
  if (!code) {
    return respond({ status: "invalid" });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "preview_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const codeHash = hashInviteCode(code);

  const { data: invite, error: invErr } = await admin
    .from("couple_invites")
    .select("id, couple_id, status, expires_at, created_by")
    .eq("code_hash", codeHash)
    .maybeSingle();

  if (invErr) {
    return NextResponse.json(
      { error: "preview_failed" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  if (!invite) {
    return respond({ status: "invalid" });
  }

  if (invite.status === "accepted") {
    return respond({ status: "accepted" });
  }

  if (invite.status === "declined") {
    return respond({ status: "declined" });
  }

  if (
    invite.status === "expired" ||
    new Date(invite.expires_at as string).getTime() <= Date.now()
  ) {
    return respond({ status: "expired" });
  }

  const [coupleRes, inviterRes, countRes] = await Promise.all([
    admin
      .from("couples")
      .select("name")
      .eq("id", invite.couple_id as string)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("display_name")
      .eq("id", invite.created_by as string)
      .maybeSingle(),
    admin
      .from("couple_members")
      .select("profile_id", { count: "exact", head: true })
      .eq("couple_id", invite.couple_id as string),
  ]);

  if (coupleRes.error || inviterRes.error || countRes.error) {
    return NextResponse.json(
      { error: "preview_failed" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  const memberCount = countRes.count ?? 0;
  if (memberCount >= 2) {
    return respond({ status: "full" });
  }

  return respond({
    status: "valid",
    coupleName: (coupleRes.data?.name as string | undefined) ?? "Our little world",
    inviterName: (inviterRes.data?.display_name as string | undefined) ?? "Your partner",
    memberCount,
    expiresAt: invite.expires_at as string,
  });
}
