"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { GameViewport } from "@/components/game/GameViewport";
import { BrandMark } from "@/components/brand/Logo";
import { useAppStore } from "@/lib/stores/appStore";
import type { CharacterDraft } from "@/lib/schemas/character";

const GUEST_DRAFT: CharacterDraft = {
  name: "Visitor",
  skinTone: "peach",
  hairStyle: "bob",
  hairColor: "espresso",
  outfitColor: "lavender",
};

export default function PlayPage() {
  const router = useRouter();
  const characterDraft = useAppStore((s) => s.characterDraft);
  const onboarded = useAppStore((s) => s.onboarded);
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    void supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: string, s: Session | null) => setSession(s),
    );
    return () => subscription.unsubscribe();
  }, []);

  // First-time players get routed through onboarding. Guest sessions
  // (no user) skip this — they keep the default visitor appearance.
  useEffect(() => {
    if (authChecked && session?.user && !onboarded) {
      router.replace("/onboarding");
    }
  }, [authChecked, session, onboarded, router]);

  if (!authChecked) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <BrandMark size={64} />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <BrandMark size={64} />
        <h1 className="font-display text-3xl font-bold text-text">
          Your world awaits
        </h1>
        <p className="max-w-sm font-body text-muted">
          Sign in to step inside. You can peek around as a guest first.
        </p>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="rounded-2xl bg-primary px-6 py-3 font-display font-semibold text-white shadow-luvia-sm"
          >
            Sign in
          </Link>
          <button
            onClick={() => setSession({ user: null } as unknown as Session)}
            className="rounded-2xl border-2 border-border bg-surface px-6 py-3 font-display font-semibold text-text"
          >
            Peek as guest
          </button>
        </div>
      </main>
    );
  }

  const appearance = characterDraft ?? GUEST_DRAFT;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark size={36} />
          <span className="font-display text-xl font-bold tracking-wide text-text">
            LUVIA
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="rounded-full border border-border bg-surface px-4 py-1.5 font-body text-sm font-semibold text-text hover:border-primary"
          >
            Settings
          </Link>
          <Link
            href="/onboarding"
            className="rounded-full bg-primary-soft px-4 py-1.5 font-body text-sm font-semibold text-primary"
          >
            Character
          </Link>
        </div>
      </header>

      <GameViewport appearance={appearance} />

      <p className="text-center font-body text-xs text-muted">
        Phase 00 foundation — one cottage, two rooms, one very patient placeholder art set.
      </p>
    </main>
  );
}
