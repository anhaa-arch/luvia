"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { BrandMark } from "@/components/brand/Logo";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isSignup = mode === "signup";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      if (isSignup) {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName || email.split("@")[0] },
            emailRedirectTo: `${window.location.origin}/play`,
          },
        });
        if (err) throw err;
        if (!data.session) {
          setNotice("Check your email to confirm your account, then sign in.");
        } else {
          router.push("/play");
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (err) throw err;
        router.push("/play");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-8 shadow-luvia">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <BrandMark size={56} />
        <h1 className="font-display text-2xl font-bold text-text">
          {isSignup ? "Begin your world" : "Welcome back"}
        </h1>
        <p className="font-body text-sm text-muted">
          {isSignup
            ? "Create an account to build a home for two."
            : "Sign in to visit your little world."}
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        {isSignup && (
          <label className="flex flex-col gap-1">
            <span className="font-body text-xs font-semibold text-muted">Display name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              placeholder="e.g. AnkhAA"
              className="rounded-xl border border-border bg-bg px-4 py-2.5 font-body text-text outline-none focus:border-primary"
            />
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="font-body text-xs font-semibold text-muted">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="rounded-xl border border-border bg-bg px-4 py-2.5 font-body text-text outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-body text-xs font-semibold text-muted">Password</span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="rounded-xl border border-border bg-bg px-4 py-2.5 font-body text-text outline-none focus:border-primary"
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
          className="mt-2 rounded-2xl bg-primary px-4 py-3 font-display text-base font-semibold text-white shadow-luvia-sm transition hover:brightness-105 disabled:opacity-60"
        >
          {loading ? "One moment…" : isSignup ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-center font-body text-sm text-muted">
        {isSignup ? "Already have an account? " : "New to LUVIA? "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className="font-semibold text-primary hover:underline"
        >
          {isSignup ? "Sign in" : "Create one"}
        </Link>
      </p>
    </div>
  );
}
