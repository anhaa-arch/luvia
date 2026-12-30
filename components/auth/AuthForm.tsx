"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { BrandMark } from "@/components/brand/Logo";
import {
  buildAuthInviteHref,
  clearPendingInviteCode,
  getPendingInviteCode,
  INVITE_RECOVERY_COPY,
  normalizeInviteCode,
  safeDisplayName,
  setPendingInviteCode,
  type InvitePreviewResult,
} from "@/lib/invites/code";
import { ensureProfile, fetchInvitePreview } from "@/lib/supabase/rpc";

const subscribeNoop = () => () => {};
const getServerNull = () => null;

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const submittingRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [previewState, setPreviewState] = useState<{
    code: string;
    result: InvitePreviewResult;
  } | null>(null);

  const rawUrlCode = searchParams.get("code");
  const urlCode = rawUrlCode !== null ? normalizeInviteCode(rawUrlCode) : null;
  const storedCode = useSyncExternalStore(subscribeNoop, getPendingInviteCode, getServerNull);

  const pendingCode = dismissed ? null : rawUrlCode !== null ? urlCode : storedCode;
  const isMalformedUrlCode = !dismissed && rawUrlCode !== null && urlCode === null;

  const isSignup = mode === "signup";

  // Sync URL ?code= into sessionStorage so refreshes and auth redirects keep it.
  useEffect(() => {
    if (dismissed || rawUrlCode === null) return;
    if (urlCode) {
      setPendingInviteCode(urlCode);
    } else {
      clearPendingInviteCode();
    }
  }, [dismissed, rawUrlCode, urlCode]);

  // Load safe server-side preview so the user sees who invited them.
  useEffect(() => {
    if (!pendingCode) return;
    let cancelled = false;
    fetchInvitePreview(pendingCode)
      .then((result) => {
        if (cancelled) return;
        setPreviewState({ code: pendingCode, result });
        if (result.status !== "valid") {
          clearPendingInviteCode();
        }
      })
      .catch(() => {
        /* preview is decorative on auth screen — keep invite code intact */
      });
    return () => {
      cancelled = true;
    };
  }, [pendingCode]);

  const preview: InvitePreviewResult | null = dismissed
    ? null
    : isMalformedUrlCode
      ? { status: "invalid" }
      : previewState && previewState.code === pendingCode
        ? previewState.result
        : null;

  function dismissInvite() {
    clearPendingInviteCode();
    setDismissed(true);
    setPreviewState(null);
    router.replace(isSignup ? "/signup" : "/login");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);
    setNotice(null);
    setLoading(true);

    const activeCode = dismissed ? null : pendingCode ?? getPendingInviteCode();
    const destination = activeCode
      ? `/couple?code=${encodeURIComponent(activeCode)}`
      : "/play";

    try {
      const supabase = getSupabaseBrowser();
      if (isSignup) {
        const cleanName = safeDisplayName(displayName, email);
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: cleanName },
            emailRedirectTo: `${window.location.origin}${destination}`,
          },
        });
        if (err) throw err;
        if (!data.session) {
          setNotice(
            activeCode
              ? "Check your email to confirm your account. Your invitation is saved and will open automatically."
              : "Check your email to confirm your account, then sign in.",
          );
          return;
        }
        try {
          await ensureProfile(cleanName);
        } catch {
          /* trigger or next step will retry idempotently */
        }
        router.replace(destination);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (err) throw err;
        try {
          await ensureProfile();
        } catch {
          /* trigger or next step will retry idempotently */
        }
        router.replace(destination);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  }

  const switchHref = buildAuthInviteHref(isSignup ? "/login" : "/signup", pendingCode);
  const hasValidInvite = preview?.status === "valid";
  const hasBrokenInvite = preview !== null && preview.status !== "valid";

  return (
    <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-6 shadow-luvia sm:p-8">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <BrandMark size={56} />
        <h1 className="font-display text-2xl font-bold text-text">
          {hasValidInvite
            ? isSignup
              ? "Create account & join"
              : "Sign in & join"
            : isSignup
              ? "Begin your world"
              : "Welcome back"}
        </h1>
        <p className="font-body text-sm text-muted">
          {hasValidInvite
            ? `You're joining ${preview.inviterName} in ${preview.coupleName}.`
            : isSignup
              ? "Create an account to build a home for two."
              : "Sign in to visit your little world."}
        </p>
      </div>

      {hasValidInvite && (
        <div
          data-testid="invite-context-banner"
          className="mb-5 rounded-2xl border border-primary/40 bg-primary-soft/60 px-4 py-3 text-center"
        >
          <p className="font-body text-sm font-semibold text-text">
            Invited by {preview.inviterName}
          </p>
          <p className="mt-0.5 font-body text-xs text-muted">
            We&apos;ll take you straight into {preview.coupleName} after you{" "}
            {isSignup ? "sign up" : "sign in"}.
          </p>
        </div>
      )}

      {hasBrokenInvite && (
        <div className="mb-5 rounded-2xl border border-accent/40 bg-accent-soft/70 px-4 py-3 text-center">
          <p className="font-body text-sm font-semibold text-accent">
            {INVITE_RECOVERY_COPY[preview.status].title}
          </p>
          <p className="mt-1 font-body text-xs text-muted">
            {INVITE_RECOVERY_COPY[preview.status].message}
          </p>
          <button
            type="button"
            onClick={dismissInvite}
            className="mt-2 font-body text-xs font-semibold text-primary hover:underline"
          >
            Continue without this invitation
          </button>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {isSignup && (
          <label className="flex flex-col gap-1">
            <span className="font-body text-xs font-semibold text-muted">Display name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              autoComplete="name"
              placeholder="What should your partner call you?"
              className="rounded-xl border border-border bg-bg px-4 py-3 font-body text-text outline-none focus:border-primary"
            />
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="font-body text-xs font-semibold text-muted">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="rounded-xl border border-border bg-bg px-4 py-3 font-body text-text outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-body text-xs font-semibold text-muted">Password</span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="rounded-xl border border-border bg-bg px-4 py-3 font-body text-text outline-none focus:border-primary"
          />
        </label>

        {error && (
          <p className="rounded-xl bg-accent-soft px-4 py-2 font-body text-sm text-accent">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-xl bg-secondary-soft px-4 py-2 font-body text-sm text-secondary">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 rounded-2xl bg-primary px-4 py-3.5 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105 disabled:opacity-60"
        >
          {loading
            ? "One moment…"
            : hasValidInvite
              ? isSignup
                ? "Create account & join"
                : "Sign in & join"
              : isSignup
                ? "Create account"
                : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-center font-body text-sm text-muted">
        {isSignup ? "Already have an account? " : "New to LUVIA? "}
        <Link href={switchHref} className="font-semibold text-primary hover:underline">
          {isSignup ? "Sign in" : "Create one"}
        </Link>
      </p>
    </div>
  );
}
