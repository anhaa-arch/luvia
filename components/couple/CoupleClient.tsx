"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandMark } from "@/components/brand/Logo";
import { useCouple } from "@/lib/hooks/useCouple";
import {
  acceptInvite,
  createCouple,
  createInvite,
  declineInvite,
  invitePreview,
  type InvitePreview,
} from "@/lib/supabase/rpc";

const CODE_STORAGE_KEY = "luvia-last-invite-code";

const ERROR_MESSAGES: Record<string, string> = {
  already_in_couple: "You're already connected to a world.",
  already_member: "You're already part of this world.",
  couple_full: "This world already has two hearts in it.",
  invite_expired: "That invitation has expired — ask for a fresh one.",
  invite_pending: "That invitation was already used.",
  invite_accepted: "That invitation was already accepted.",
  invite_declined: "That invitation was declined.",
  invalid_code: "We couldn't find that invitation code.",
  not_initiator: "Only the world creator can make invitations.",
  no_couple: "Create your world first.",
};

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  for (const [key, text] of Object.entries(ERROR_MESSAGES)) {
    if (msg.includes(key)) return text;
  }
  return msg || "Something went wrong";
}

export function CoupleClient() {
  const searchParams = useSearchParams();
  const { loading, couple, members, partner, isComplete, refresh } = useCouple();

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Join side. Code may arrive via ?code= share link.
  const [joinCode, setJoinCode] = useState(
    () => searchParams.get("code")?.toUpperCase() ?? "",
  );
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Invitation code state (creator side). Plaintext is only available
  // right after create_invite() — we keep it in state + sessionStorage.
  const [inviteCode, setInviteCode] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return sessionStorage.getItem(CODE_STORAGE_KEY);
  });
  const [copied, setCopied] = useState(false);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  }

  const handleCreateWorld = () =>
    run("create", async () => {
      await createCouple();
      refresh();
    });

  const handleGenerateCode = () =>
    run("invite", async () => {
      const code = await createInvite();
      setInviteCode(code);
      sessionStorage.setItem(CODE_STORAGE_KEY, code);
      refresh();
    });

  const handleLookup = () =>
    run("lookup", async () => {
      setPreviewLoading(true);
      try {
        const p = await invitePreview(joinCode);
        setPreview(p);
        if (!p) setError("We couldn't find that invitation code.");
      } finally {
        setPreviewLoading(false);
      }
    });

  const handleAccept = () =>
    run("accept", async () => {
      await acceptInvite(joinCode);
      setPreview(null);
      setJoinCode("");
      setNotice("Welcome to your little world together!");
      refresh();
    });

  const handleDecline = () =>
    run("decline", async () => {
      await declineInvite(joinCode);
      setPreview(null);
      setJoinCode("");
      setNotice("No worries — the invitation was declined.");
    });

  const shareUrl = inviteCode
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/couple?code=${inviteCode}`
    : null;

  async function copyInvite() {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(shareUrl ?? inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <BrandMark size={64} />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col items-center gap-3 text-center">
        <BrandMark size={56} />
        <h1 className="font-display text-3xl font-bold text-text">
          {isComplete ? "Your world is ready" : "Find your person"}
        </h1>
        <p className="font-body text-muted">
          LUVIA is a home for exactly two — invite someone you love.
        </p>
      </header>

      {error && (
        <p className="rounded-xl bg-accent-soft px-4 py-2.5 text-center font-body text-sm text-accent">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl bg-secondary-soft px-4 py-2.5 text-center font-body text-sm text-secondary">
          {notice}
        </p>
      )}

      {/* ---------- No couple yet ---------- */}
      {!couple && (
        <section className="flex flex-col gap-6">
          <button
            onClick={handleCreateWorld}
            disabled={busy === "create"}
            className="rounded-3xl bg-primary px-6 py-5 font-display text-xl font-semibold text-white shadow-luvia transition hover:brightness-105 disabled:opacity-60"
          >
            {busy === "create" ? "Building…" : "Create our little world"}
          </button>
          <p className="text-center font-body text-sm text-muted">
            This makes your shared home and a private invitation code.
          </p>

          <div className="flex items-center gap-4">
            <div className="h-px flex-1 bg-border" />
            <span className="font-body text-xs font-semibold uppercase tracking-wide text-muted">
              or join with a code
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <JoinForm
            code={joinCode}
            setCode={setJoinCode}
            preview={preview}
            previewLoading={previewLoading}
            busy={busy}
            onLookup={handleLookup}
            onAccept={handleAccept}
            onDecline={handleDecline}
          />
        </section>
      )}

      {/* ---------- Couple exists, waiting for partner ---------- */}
      {couple && !isComplete && (
        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-6 shadow-luvia">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-body text-xs font-semibold uppercase tracking-wide text-muted">
                World
              </p>
              <p className="font-display text-xl font-bold text-text">{couple.name}</p>
            </div>
            <span className="rounded-full bg-accent-soft px-4 py-1.5 font-body text-sm font-semibold text-accent">
              Waiting for partner
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-body text-sm font-semibold text-text">
              Invite your person with this code
            </p>
            {inviteCode ? (
              <div className="flex items-center gap-3">
                <code className="flex-1 rounded-2xl border-2 border-dashed border-primary bg-primary-soft px-4 py-3 text-center font-display text-2xl font-bold tracking-[0.3em] text-primary">
                  {inviteCode}
                </code>
                <button
                  onClick={copyInvite}
                  className="rounded-2xl bg-secondary px-5 py-3 font-display font-semibold text-white shadow-luvia-sm"
                >
                  {copied ? "Copied!" : "Copy link"}
                </button>
              </div>
            ) : (
              <button
                onClick={handleGenerateCode}
                disabled={busy === "invite"}
                className="rounded-2xl bg-primary px-5 py-3.5 font-display font-semibold text-white shadow-luvia-sm disabled:opacity-60"
              >
                {busy === "invite" ? "Conjuring…" : "Generate invite code"}
              </button>
            )}
            {inviteCode && (
              <p className="font-body text-xs text-muted">
                Link: {shareUrl} — expires in 72 hours. Generating a new code
                invalidates the old one.
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-bg p-4">
            <p className="mb-2 font-body text-xs font-semibold uppercase tracking-wide text-muted">
              Members ({members.length}/2)
            </p>
            {members.map((m) => (
              <p key={m.profile_id} className="font-body text-sm text-text">
                • {m.display_name} <span className="text-muted">({m.role})</span>
                {m.last_seen_at && (
                  <span className="ml-2 text-xs text-muted">
                    last seen {new Date(m.last_seen_at).toLocaleString()}
                  </span>
                )}
              </p>
            ))}
            {members.length === 1 && (
              <p className="mt-1 font-body text-xs text-muted">
                Your cottage, garden and characters are created automatically
                the moment they accept.
              </p>
            )}
          </div>
        </section>
      )}

      {/* ---------- Couple complete ---------- */}
      {isComplete && (
        <section className="flex flex-col items-center gap-5 rounded-3xl border border-border bg-surface p-8 text-center shadow-luvia">
          <div className="flex items-center gap-3">
            {members.map((m) => (
              <div key={m.profile_id} className="flex flex-col items-center gap-1">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand-blush to-brand-lavender font-display text-xl font-bold text-white">
                  {(m.display_name ?? "?").slice(0, 1).toUpperCase()}
                </div>
                <span className="font-body text-sm font-semibold text-text">
                  {m.display_name}
                </span>
              </div>
            ))}
          </div>
          <p className="font-body text-muted">
            {partner ? `You and ${partner.display_name} share ${couple?.name}.` : ""}
          </p>
          <Link
            href="/play"
            className="rounded-2xl bg-primary px-8 py-3.5 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105"
          >
            Enter your world
          </Link>
        </section>
      )}

      <Link href="/" className="text-center font-body text-sm text-muted hover:text-text">
        ← Back home
      </Link>
    </main>
  );
}

function JoinForm({
  code,
  setCode,
  preview,
  previewLoading,
  busy,
  onLookup,
  onAccept,
  onDecline,
}: {
  code: string;
  setCode: (v: string) => void;
  preview: InvitePreview | null;
  previewLoading: boolean;
  busy: string | null;
  onLookup: () => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-6 shadow-luvia">
      <label className="flex flex-col gap-1">
        <span className="font-body text-xs font-semibold text-muted">
          Invitation code
        </span>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
          placeholder="ABCDEFGH"
          className="rounded-xl border border-border bg-bg px-4 py-3 text-center font-display text-xl font-bold tracking-[0.3em] text-text outline-none focus:border-primary"
        />
      </label>

      {!preview ? (
        <button
          onClick={onLookup}
          disabled={code.length !== 8 || busy === "lookup" || previewLoading}
          className="rounded-2xl bg-secondary px-5 py-3 font-display font-semibold text-white shadow-luvia-sm disabled:opacity-50"
        >
          {previewLoading ? "Looking…" : "Find invitation"}
        </button>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl bg-bg p-4">
          <p className="font-body text-sm text-text">
            <span className="font-semibold">{preview.inviter_name}</span> invited you
            to <span className="font-semibold">{preview.couple_name}</span>
            {preview.member_count >= 2 ? " — but it's already full." : "."}
          </p>
          <p className="font-body text-xs text-muted">
            {preview.member_count}/2 hearts inside · expires{" "}
            {new Date(preview.expires_at).toLocaleDateString()}
          </p>
          <div className="flex gap-2">
            <button
              onClick={onAccept}
              disabled={preview.member_count >= 2 || busy === "accept"}
              className="flex-1 rounded-xl bg-primary px-4 py-2.5 font-display font-semibold text-white disabled:opacity-50"
            >
              {busy === "accept" ? "Joining…" : "Accept"}
            </button>
            <button
              onClick={onDecline}
              disabled={busy === "decline"}
              className="flex-1 rounded-xl border border-border bg-surface px-4 py-2.5 font-display font-semibold text-muted"
            >
              Decline
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
