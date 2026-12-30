"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { BrandMark } from "@/components/brand/Logo";
import { useCouple } from "@/lib/hooks/useCouple";
import {
  buildAuthInviteHref,
  buildInviteUrl,
  classifyInviteError,
  clearPendingInviteCode,
  friendlyInviteError,
  getLastInviteCode,
  getPendingInviteCode,
  INVITE_RECOVERY_COPY,
  normalizeInviteCode,
  setLastInviteCode,
  setPendingInviteCode,
  type InvitePreviewResult,
} from "@/lib/invites/code";
import { useAppStore } from "@/lib/stores/appStore";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  acceptInvite,
  createCouple,
  createInvite,
  ensureProfile,
  fetchInvitePreview,
} from "@/lib/supabase/rpc";

type RecoveryState =
  | { kind: "invalid" | "expired" | "accepted" | "declined" | "full" }
  | { kind: "already_in_couple" };

const subscribeNoop = () => () => {};
const getServerNull = () => null;
const getServerFalse = () => false;
const getNativeShareSupported = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below */
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function CoupleClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const { loading: coupleLoading, uid, couple, members, partner, isComplete, refresh } =
    useCouple();

  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const rawUrlCode = searchParams.get("code");
  const normalizedUrlCode = rawUrlCode !== null ? normalizeInviteCode(rawUrlCode) : null;
  const storedPendingCode = useSyncExternalStore(
    subscribeNoop,
    getPendingInviteCode,
    getServerNull,
  );
  const canNativeShare = useSyncExternalStore(
    subscribeNoop,
    getNativeShareSupported,
    getServerFalse,
  );

  const activeCode = dismissed
    ? null
    : rawUrlCode !== null
      ? normalizedUrlCode
      : storedPendingCode;
  const isMalformedUrlCode = !dismissed && rawUrlCode !== null && normalizedUrlCode === null;

  const [previewState, setPreviewState] = useState<{
    code: string;
    result: InvitePreviewResult | null;
    error: string | null;
  } | null>(null);
  const [acceptRecovery, setAcceptRecovery] = useState<RecoveryState | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  // Creator-side state (plaintext code lives only in React state + sessionStorage).
  const [inviteCode, setInviteCode] = useState<string | null>(() => getLastInviteCode());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Guards against React StrictMode double-effects and duplicate submissions.
  const acceptAttemptedKeyRef = useRef<string | null>(null);
  const createInFlightRef = useRef(false);
  const inviteInFlightRef = useRef(false);

  // Track Supabase auth session and refresh couple data on auth transitions.
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    let active = true;
    void supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (!active) return;
      setSession(data.session);
      setAuthChecked(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, nextSession: Session | null) => {
      if (!active) return;
      setSession(nextSession);
      setAuthChecked(true);
      refresh();
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refresh]);

  // Persist URL ?code= into sessionStorage (external side effect only).
  useEffect(() => {
    if (dismissed || rawUrlCode === null) return;
    if (normalizedUrlCode) {
      setPendingInviteCode(normalizedUrlCode);
    } else {
      clearPendingInviteCode();
    }
  }, [dismissed, rawUrlCode, normalizedUrlCode]);

  // Load safe server-side preview whenever we have an invitation code.
  useEffect(() => {
    if (!activeCode) return;
    let cancelled = false;
    fetchInvitePreview(activeCode)
      .then((result) => {
        if (cancelled) return;
        setPreviewState({ code: activeCode, result, error: null });
        if (result.status !== "valid") {
          clearPendingInviteCode();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewState({
          code: activeCode,
          result: null,
          error: err instanceof Error ? err.message : "Could not load invitation.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [activeCode]);

  const isAuthenticated = !!session?.user;
  const preview =
    activeCode && previewState?.code === activeCode ? previewState.result : null;
  const previewError =
    activeCode && previewState?.code === activeCode ? previewState.error : null;
  const checkingInvite = !!activeCode && previewState?.code !== activeCode;

  // Derived recovery state handles malformed URLs, non-valid previews, and
  // already-complete couples without synchronous setState in effects.
  const recovery = useMemo<RecoveryState | null>(() => {
    if (acceptRecovery) return acceptRecovery;
    if (isMalformedUrlCode) return { kind: "invalid" };
    if (preview && preview.status !== "valid") return { kind: preview.status };
    if (isAuthenticated && isComplete && activeCode && preview?.status === "valid") {
      return { kind: "already_in_couple" };
    }
    return null;
  }, [acceptRecovery, isMalformedUrlCode, preview, isAuthenticated, isComplete, activeCode]);

  // Clear stale pending invite code when an already-complete couple opens a valid link.
  useEffect(() => {
    if (recovery?.kind === "already_in_couple") {
      clearPendingInviteCode();
    }
  }, [recovery?.kind]);

  // Automatically process a valid invitation once the user is authenticated.
  useEffect(() => {
    if (!activeCode || !preview || preview.status !== "valid") return;
    if (!authChecked || coupleLoading || !session?.user || !uid) return;
    if (recovery || redirecting) return;

    const attemptKey = `${uid}:${activeCode}`;
    if (acceptAttemptedKeyRef.current === attemptKey) return;
    acceptAttemptedKeyRef.current = attemptKey;

    let cancelled = false;
    void (async () => {
      if (cancelled) return;
      setAccepting(true);
      setError(null);
      setNotice(null);
      try {
        await ensureProfile();
        await acceptInvite(activeCode);
        clearPendingInviteCode();
        completeOnboarding();
        if (!cancelled) {
          setRedirecting(true);
        }
        router.replace("/play");
      } catch (err) {
        clearPendingInviteCode();
        if (cancelled) return;
        const kind = classifyInviteError(err);
        if (kind === "already_member") {
          setNotice("This is your own world's invitation — share this link with your partner.");
          setDismissed(true);
          router.replace("/couple");
        } else if (kind === "already_in_couple") {
          setAcceptRecovery({ kind: "already_in_couple" });
        } else if (
          kind === "invalid" ||
          kind === "expired" ||
          kind === "accepted" ||
          kind === "declined" ||
          kind === "full"
        ) {
          setAcceptRecovery({ kind });
        } else {
          setError(friendlyInviteError(err));
        }
      } finally {
        if (!cancelled) setAccepting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    activeCode,
    preview,
    authChecked,
    coupleLoading,
    session,
    uid,
    recovery,
    redirecting,
    completeOnboarding,
    router,
  ]);

  const handleDismissInvite = useCallback(() => {
    clearPendingInviteCode();
    setDismissed(true);
    setPreviewState(null);
    setAcceptRecovery(null);
    setError(null);
    setNotice(null);
    router.replace("/couple");
  }, [router]);

  const handleCreateWorld = useCallback(async () => {
    if (createInFlightRef.current) return;
    createInFlightRef.current = true;
    setBusy("create");
    setError(null);
    setNotice(null);
    try {
      await ensureProfile();
      await createCouple();
      try {
        const code = await createInvite();
        setInviteCode(code);
        setLastInviteCode(code);
      } catch {
        /* user can retry generating a link from the waiting screen */
      }
      refresh();
    } catch (err) {
      setError(friendlyInviteError(err));
    } finally {
      setBusy(null);
      createInFlightRef.current = false;
    }
  }, [refresh]);

  const handleGenerateCode = useCallback(async () => {
    if (inviteInFlightRef.current) return;
    inviteInFlightRef.current = true;
    setBusy("invite");
    setError(null);
    setNotice(null);
    try {
      const code = await createInvite();
      setInviteCode(code);
      setLastInviteCode(code);
      setNotice("Fresh invitation link ready — any previous link has expired.");
      refresh();
    } catch (err) {
      setError(friendlyInviteError(err));
    } finally {
      setBusy(null);
      inviteInFlightRef.current = false;
    }
  }, [refresh]);

  const shareUrl =
    inviteCode && typeof window !== "undefined"
      ? buildInviteUrl(window.location.origin, inviteCode)
      : null;

  const handleCopyLink = useCallback(async () => {
    if (!shareUrl) return;
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      setNotice("Invitation link copied — send it to your partner.");
      setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Could not copy automatically. Please select and copy the link below.");
    }
  }, [shareUrl]);

  const handleShare = useCallback(async () => {
    if (!shareUrl) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Join my world on LUVIA",
          text: "Come join our private little world together on LUVIA.",
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      setNotice("Invitation link copied — paste it to share with your partner.");
      setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Sharing is unavailable in this browser. Copy the link below to send it.");
    }
  }, [shareUrl]);

  const willAutoAccept =
    isAuthenticated &&
    !!activeCode &&
    preview?.status === "valid" &&
    !recovery &&
    !error &&
    !isComplete &&
    !redirecting;
  const isResolving =
    !authChecked || coupleLoading || checkingInvite || accepting || redirecting || willAutoAccept;

  if (isResolving) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
        <div className="animate-luvia-float">
          <BrandMark size={64} />
        </div>
        <p className="font-display text-lg font-semibold text-text">
          {accepting || redirecting || willAutoAccept ? "Joining your partner…" : "One moment…"}
        </p>
        {(accepting || redirecting || willAutoAccept) && preview?.status === "valid" && (
          <p className="font-body text-sm text-muted">
            Opening {preview.coupleName} with {preview.inviterName}.
          </p>
        )}
      </main>
    );
  }

  // ---------- Recovery screen ----------
  if (recovery) {
    const isAlreadyInCouple = recovery.kind === "already_in_couple";
    const title = isAlreadyInCouple
      ? "You're already in a shared world"
      : INVITE_RECOVERY_COPY[recovery.kind].title;
    const message = isAlreadyInCouple
      ? couple
        ? `You're currently part of "${couple.name}"${partner ? ` with ${partner.display_name}` : ""}. Opening this invitation won't change your existing world.`
        : "Each LUVIA account can belong to one private world at a time, so opening this invitation won't change your membership."
      : INVITE_RECOVERY_COPY[recovery.kind].message;

    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
        <BrandMark size={56} />
        <section
          data-testid={`invite-recovery-${recovery.kind}`}
          className="flex w-full flex-col items-center gap-5 rounded-3xl border border-border bg-surface p-6 text-center shadow-luvia sm:p-8"
        >
          <span className="rounded-full bg-accent-soft px-4 py-1.5 font-body text-xs font-semibold uppercase tracking-wide text-accent">
            {isAlreadyInCouple ? "Existing world kept safe" : "Invitation unavailable"}
          </span>
          <h1 className="font-display text-2xl font-bold text-text sm:text-3xl">{title}</h1>
          <p className="max-w-md font-body text-sm text-muted sm:text-base">{message}</p>

          <div className="flex w-full flex-col gap-3 sm:flex-row">
            {isAuthenticated && couple ? (
              <Link
                href="/play"
                className="flex-1 rounded-2xl bg-primary px-6 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105"
              >
                Return to your world
              </Link>
            ) : isAuthenticated ? (
              <button
                type="button"
                onClick={handleDismissInvite}
                className="flex-1 rounded-2xl bg-primary px-6 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105"
              >
                Create your world
              </button>
            ) : (
              <>
                <Link
                  href="/signup"
                  onClick={() => clearPendingInviteCode()}
                  className="flex-1 rounded-2xl bg-primary px-6 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105"
                >
                  Create your world
                </Link>
                <Link
                  href="/login"
                  onClick={() => clearPendingInviteCode()}
                  className="flex-1 rounded-2xl border-2 border-border bg-bg px-6 py-3.5 font-display text-base font-semibold text-text transition hover:border-primary"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </section>
        <Link href="/" className="font-body text-sm text-muted hover:text-text">
          ← Back home
        </Link>
      </main>
    );
  }

  // ---------- Second user preview (logged out, valid invite) ----------
  if (!isAuthenticated && activeCode && preview?.status === "valid") {
    const signupHref = buildAuthInviteHref("/signup", activeCode);
    const loginHref = buildAuthInviteHref("/login", activeCode);
    const expiresLabel = new Date(preview.expiresAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });

    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
        <div className="animate-luvia-float">
          <BrandMark size={64} />
        </div>
        <section
          data-testid="invite-preview-card"
          className="flex w-full flex-col items-center gap-5 rounded-3xl border border-border bg-surface p-6 text-center shadow-luvia sm:p-8"
        >
          <span className="rounded-full bg-primary-soft px-4 py-1.5 font-body text-xs font-semibold uppercase tracking-wide text-primary">
            Private invitation
          </span>
          <h1 className="font-display text-2xl font-bold text-text sm:text-3xl">
            {preview.inviterName} invited you
          </h1>
          <p className="max-w-sm font-body text-sm text-muted sm:text-base">
            Join <span className="font-semibold text-text">{preview.inviterName}</span> in{" "}
            <span className="font-semibold text-text">{preview.coupleName}</span> — a cozy
            private world made for just the two of you.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 font-body text-xs text-muted">
            <span className="rounded-full bg-bg px-3 py-1">
              {preview.memberCount}/2 inside
            </span>
            <span className="rounded-full bg-bg px-3 py-1">Expires {expiresLabel}</span>
          </div>

          <div className="mt-1 flex w-full flex-col gap-3">
            <Link
              href={signupHref}
              className="w-full rounded-2xl bg-primary px-6 py-4 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105"
            >
              Accept invitation
            </Link>
            <Link
              href={loginHref}
              className="w-full rounded-2xl border-2 border-border bg-bg px-6 py-3.5 font-display text-base font-semibold text-text transition hover:border-primary"
            >
              Already have an account? Sign in
            </Link>
          </div>

          <p className="font-body text-xs text-muted">
            You&apos;ll join automatically right after signing in — no code needed.
          </p>

          <button
            type="button"
            onClick={handleDismissInvite}
            className="font-body text-xs text-muted hover:text-text hover:underline"
          >
            Not for you? Start your own world
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10 sm:gap-8 sm:px-6">
      <header className="flex flex-col items-center gap-3 text-center">
        <BrandMark size={56} />
        <h1 className="font-display text-3xl font-bold text-text">
          {isComplete
            ? "Your world is ready"
            : couple
              ? "Invite your partner"
              : "Create your world"}
        </h1>
        <p className="max-w-md font-body text-sm text-muted sm:text-base">
          {isComplete
            ? "Both hearts are home."
            : couple
              ? "Send this private link to your partner. They'll join automatically the moment they open it and sign in."
              : "LUVIA is a private shared world designed for exactly two people."}
        </p>
      </header>

      {(error || previewError) && (
        <p className="rounded-xl bg-accent-soft px-4 py-2.5 text-center font-body text-sm text-accent">
          {error ?? previewError}
        </p>
      )}
      {notice && (
        <p className="rounded-xl bg-secondary-soft px-4 py-2.5 text-center font-body text-sm text-secondary">
          {notice}
        </p>
      )}

      {/* ---------- Logged out, no invite code ---------- */}
      {!isAuthenticated && (
        <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-6 text-center shadow-luvia sm:p-8">
          <Link
            href="/signup"
            className="rounded-2xl bg-primary px-6 py-4 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105"
          >
            Create your world
          </Link>
          <Link
            href="/login"
            className="rounded-2xl border-2 border-border bg-bg px-6 py-3.5 font-display text-base font-semibold text-text transition hover:border-primary"
          >
            Sign in
          </Link>
          <p className="mt-1 font-body text-xs text-muted">
            Got an invitation link from your partner? Open it directly to join automatically.
          </p>
        </section>
      )}

      {/* ---------- Authenticated, no couple yet ---------- */}
      {isAuthenticated && !couple && (
        <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-6 text-center shadow-luvia sm:p-8">
          <button
            type="button"
            onClick={() => void handleCreateWorld()}
            disabled={busy === "create"}
            className="rounded-2xl bg-primary px-6 py-4 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105 disabled:opacity-60"
          >
            {busy === "create" ? "Creating your world…" : "Create your world"}
          </button>
          <p className="font-body text-sm text-muted">
            We&apos;ll create your private shared space and generate a one-time invitation link
            for your partner.
          </p>
          <p className="font-body text-xs text-muted">
            Joining your partner instead? Just open the invitation link they sent you.
          </p>
        </section>
      )}

      {/* ---------- Couple exists, waiting for partner ---------- */}
      {isAuthenticated && couple && !isComplete && (
        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-6 shadow-luvia sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-body text-xs font-semibold uppercase tracking-wide text-muted">
                Your world
              </p>
              <p className="font-display text-xl font-bold text-text">{couple.name}</p>
            </div>
            <span className="rounded-full bg-accent-soft px-3.5 py-1.5 font-body text-xs font-semibold text-accent">
              Waiting for partner · {members.length}/2
            </span>
          </div>

          {shareUrl ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl border-2 border-dashed border-primary/60 bg-primary-soft/50 px-4 py-3.5">
                <p className="mb-1 font-body text-xs font-semibold text-muted">
                  Private invitation link
                </p>
                <p
                  data-testid="invite-share-url"
                  className="break-all font-body text-sm font-semibold text-text"
                >
                  {shareUrl}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="rounded-2xl bg-primary px-5 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105"
                >
                  {copied ? "Copied!" : "Copy link"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="rounded-2xl bg-secondary px-5 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105"
                >
                  {canNativeShare ? "Share" : "Share link"}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 font-body text-xs text-muted">
                <span>Valid for 72 hours · single use</span>
                <button
                  type="button"
                  onClick={() => void handleGenerateCode()}
                  disabled={busy === "invite"}
                  className="font-semibold text-primary hover:underline disabled:opacity-60"
                >
                  {busy === "invite" ? "Generating…" : "Generate new link"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="font-body text-sm text-muted">
                For your privacy, invitation links are only shown right after they&apos;re
                generated. Create a fresh link to send to your partner.
              </p>
              <button
                type="button"
                onClick={() => void handleGenerateCode()}
                disabled={busy === "invite"}
                className="rounded-2xl bg-primary px-5 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105 disabled:opacity-60"
              >
                {busy === "invite" ? "Generating…" : "Generate invite link"}
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-bg p-4">
            <p className="mb-2 font-body text-xs font-semibold uppercase tracking-wide text-muted">
              Members ({members.length}/2)
            </p>
            {members.map((m) => (
              <p key={m.profile_id} className="font-body text-sm text-text">
                • {m.display_name} <span className="text-muted">({m.role})</span>
              </p>
            ))}
            <p className="mt-2 font-body text-xs text-muted">
              Your shared home, garden, and characters appear automatically the moment your
              partner accepts.
            </p>
          </div>
        </section>
      )}

      {/* ---------- Couple complete ---------- */}
      {isAuthenticated && isComplete && (
        <section className="flex flex-col items-center gap-5 rounded-3xl border border-border bg-surface p-6 text-center shadow-luvia sm:p-8">
          <div className="flex items-center gap-4">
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
            className="w-full rounded-2xl bg-primary px-8 py-3.5 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105 sm:w-auto"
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
