"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { GameViewport } from "@/components/game/GameViewport";
import { BrandMark } from "@/components/brand/Logo";
import { useAppStore } from "@/lib/stores/appStore";
import { useCouple } from "@/lib/hooks/useCouple";
import { characterDraftSchema, type CharacterDraft } from "@/lib/schemas/character";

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
  const [isGuest, setIsGuest] = useState(false);
  const [dbCharacter, setDbCharacter] = useState<CharacterDraft | null>(null);
  const [partnerOnline, setPartnerOnline] = useState<boolean | null>(null);
  // null = still checking; true/false = DB character row exists for this user.
  const [hasDbCharacter, setHasDbCharacter] = useState<boolean | null>(null);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const coupleState = useCouple();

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

  const uid = session?.user?.id ?? null;
  const isRealUser = !!uid && !isGuest;

  // A persisted characters row means onboarding already happened — the
  // local `onboarded` flag alone is not authoritative (fresh devices,
  // cleared storage, or accounts provisioned outside the UI).
  useEffect(() => {
    if (!uid || isGuest) return;
    const supabase = getSupabaseBrowser();
    void supabase
      .from("characters")
      .select("id")
      .eq("profile_id", uid)
      .limit(1)
      .then(({ data, error }: { data: { id: string }[] | null; error: unknown }) => {
        if (!error) setHasDbCharacter((data?.length ?? 0) > 0);
      });
  }, [uid, isGuest]);

  // First-time players get routed through onboarding, then couple setup.
  useEffect(() => {
    if (!authChecked || !session?.user || isGuest) return;
    if (!onboarded && hasDbCharacter !== true) {
      if (hasDbCharacter === false) router.replace("/onboarding");
      return;
    }
    if (!onboarded) completeOnboarding();
    if (!coupleState.loading && coupleState.isComplete === false) {
      router.replace("/couple");
    }
  }, [authChecked, session, isGuest, onboarded, hasDbCharacter, completeOnboarding, coupleState.loading, coupleState.isComplete, router]);

  // Load the persisted character once the couple world exists.
  useEffect(() => {
    if (!isRealUser || !coupleState.isComplete) return;
    const supabase = getSupabaseBrowser();
    void (async () => {
      const { data: char } = await supabase
        .from("characters")
        .select("id, name")
        .eq("profile_id", uid)
        .maybeSingle();
      if (!char) return;
      const { data: app } = await supabase
        .from("character_appearance")
        .select("skin_tone, hair_style, hair_color, outfit_color")
        .eq("character_id", char.id)
        .maybeSingle();
      const draft = {
        name: char.name as string,
        skinTone: app?.skin_tone ?? "peach",
        hairStyle: app?.hair_style ?? "bob",
        hairColor: app?.hair_color ?? "espresso",
        outfitColor: app?.outfit_color ?? "blush",
      };
      const parsed = characterDraftSchema.safeParse(draft);
      if (parsed.success) setDbCharacter(parsed.data);
    })();
  }, [isRealUser, coupleState.isComplete, uid]);

  if (!authChecked || (isRealUser && coupleState.loading)) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <BrandMark size={64} />
      </main>
    );
  }

  if (!session && !isGuest) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <BrandMark size={64} />
        <h1 className="font-display text-3xl font-bold text-text">
          Your world awaits
        </h1>
        <p className="max-w-sm font-body text-muted">
          LUVIA is a home for two. Sign in, or peek around as a guest first.
        </p>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="rounded-2xl bg-primary px-6 py-3 font-display font-semibold text-white shadow-luvia-sm"
          >
            Sign in
          </Link>
          <button
            onClick={() => setIsGuest(true)}
            className="rounded-2xl border-2 border-border bg-surface px-6 py-3 font-display font-semibold text-text"
          >
            Peek as guest
          </button>
        </div>
      </main>
    );
  }

  // Real users without a complete couple get redirected above; render a
  // soft loading state while the router catches up.
  if (isRealUser && !coupleState.isComplete) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <BrandMark size={64} />
      </main>
    );
  }

  const multiplayer =
    isRealUser && coupleState.couple
      ? {
          coupleId: coupleState.couple.id,
          actorId: uid!,
          displayName:
            coupleState.members.find((m) => m.profile_id === uid)?.display_name ??
            session?.user?.email ??
            "Player",
        }
      : null;

  const appearance = dbCharacter ?? characterDraft ?? GUEST_DRAFT;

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
          {multiplayer && (
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-body text-xs font-semibold ${
                partnerOnline
                  ? "bg-sage/30 text-[#3f5c3a]"
                  : "bg-surface text-muted"
              }`}
              title={partnerOnline ? "Your person is here" : "Your person is away"}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  partnerOnline ? "bg-[#5a8a52]" : "bg-muted/50"
                }`}
              />
              {partnerOnline ? "together" : "apart"}
            </span>
          )}
          <Link
            href="/couple"
            className="rounded-full border border-border bg-surface px-4 py-1.5 font-body text-sm font-semibold text-text hover:border-primary"
          >
            Our world
          </Link>
          <Link
            href="/settings"
            className="rounded-full border border-border bg-surface px-4 py-1.5 font-body text-sm font-semibold text-text hover:border-primary"
          >
            Settings
          </Link>
        </div>
      </header>

      <GameViewport
        appearance={appearance}
        multiplayer={multiplayer}
        onPartnerPresence={setPartnerOnline}
      />

      <p className="text-center font-body text-xs text-muted">
        {multiplayer
          ? "Live shared world — your person sees you move in real time."
          : "Guest mode — sign in with your person to share this world."}
      </p>
    </main>
  );
}
