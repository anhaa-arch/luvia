"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BrandMark } from "@/components/brand/Logo";
import {
  characterDraftSchema,
  hairColors,
  hairStyles,
  outfitColors,
  skinTones,
  type CharacterDraft,
} from "@/lib/schemas/character";
import { useAppStore } from "@/lib/stores/appStore";
import { CHARACTER_COLORS } from "@/lib/game/palette";
import { getPendingInviteCode } from "@/lib/invites/code";
import { ensureProfile, saveCharacterDraft } from "@/lib/supabase/rpc";

const DEFAULT_DRAFT: CharacterDraft = {
  name: "",
  skinTone: "peach",
  hairStyle: "bob",
  hairColor: "espresso",
  outfitColor: "blush",
};

function hexToCss(hex: number) {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

function OptionChip({
  label,
  selected,
  onClick,
  swatch,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  swatch?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-3 py-2.5 font-body text-xs font-semibold transition ${
        selected
          ? "border-primary bg-primary-soft text-text"
          : "border-border bg-surface text-muted hover:border-primary/50"
      }`}
    >
      {swatch && (
        <span
          className="h-6 w-6 rounded-full border border-black/10"
          style={{ backgroundColor: swatch }}
        />
      )}
      {label}
    </button>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const setCharacterDraft = useAppStore((s) => s.setCharacterDraft);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const existing = useAppStore((s) => s.characterDraft);
  const [draft, setDraft] = useState<CharacterDraft>(existing ?? DEFAULT_DRAFT);
  const [error, setError] = useState<string | null>(null);

  const previewColors = useMemo(
    () => ({
      skin: hexToCss(CHARACTER_COLORS[draft.skinTone] ?? 0xffffff),
      hair: hexToCss(CHARACTER_COLORS[draft.hairColor] ?? 0x3a2a22),
      outfit: hexToCss(CHARACTER_COLORS[draft.outfitColor] ?? 0xf2a7bb),
    }),
    [draft],
  );

  function update<K extends keyof CharacterDraft>(key: K, value: CharacterDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  async function begin() {
    const parsed = characterDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setError("Give your character a name (1–20 characters) to begin.");
      return;
    }
    setCharacterDraft(parsed.data);
    completeOnboarding();
    // Persist the draft on the profile so world bootstrap can build the
    // character — best-effort for guests.
    try {
      await ensureProfile(parsed.data.name);
      await saveCharacterDraft(parsed.data);
    } catch {
      /* guest mode or offline — local draft still applies */
    }
    const pendingInvite = getPendingInviteCode();
    router.push(pendingInvite ? `/couple?code=${encodeURIComponent(pendingInvite)}` : "/play");
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col items-center gap-3 text-center">
        <BrandMark size={56} />
        <h1 className="font-display text-3xl font-bold text-text">
          Create your character
        </h1>
        <p className="font-body text-muted">
          This is how you&apos;ll appear in your shared world.
        </p>
      </header>

      <section className="grid gap-6 rounded-3xl border border-border bg-surface p-6 shadow-luvia sm:grid-cols-[200px_1fr]">
        {/* Live preview */}
        <div className="flex items-center justify-center">
          <div className="relative flex h-44 w-32 flex-col items-center justify-end overflow-hidden rounded-3xl bg-gradient-to-b from-brand-blue/30 to-brand-cream/60">
            <div
              className="h-16 w-16 rounded-full border-4 border-white/70 shadow-inner"
              style={{ backgroundColor: previewColors.skin }}
            />
            <div
              className="h-20 w-24 rounded-t-[2rem]"
              style={{ backgroundColor: previewColors.outfit }}
            />
            <div
              className="absolute top-8 h-8 w-16 rounded-t-full"
              style={{ backgroundColor: previewColors.hair }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <label className="flex flex-col gap-1">
            <span className="font-body text-xs font-semibold text-muted">Name</span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => update("name", e.target.value)}
              maxLength={20}
              placeholder="What should we call you?"
              className="rounded-xl border border-border bg-bg px-4 py-2.5 font-body text-text outline-none focus:border-primary"
            />
          </label>

          <div>
            <p className="mb-2 font-body text-xs font-semibold text-muted">Skin tone</p>
            <div className="flex flex-wrap gap-2">
              {skinTones.map((t) => (
                <OptionChip
                  key={t}
                  label={t}
                  selected={draft.skinTone === t}
                  swatch={hexToCss(CHARACTER_COLORS[t] ?? 0xffffff)}
                  onClick={() => update("skinTone", t)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 font-body text-xs font-semibold text-muted">Hair style</p>
            <div className="flex flex-wrap gap-2">
              {hairStyles.map((s) => (
                <OptionChip
                  key={s}
                  label={s}
                  selected={draft.hairStyle === s}
                  onClick={() => update("hairStyle", s)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 font-body text-xs font-semibold text-muted">Hair color</p>
            <div className="flex flex-wrap gap-2">
              {hairColors.map((c) => (
                <OptionChip
                  key={c}
                  label={c}
                  selected={draft.hairColor === c}
                  swatch={hexToCss(CHARACTER_COLORS[c] ?? 0x888888)}
                  onClick={() => update("hairColor", c)}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 font-body text-xs font-semibold text-muted">Outfit color</p>
            <div className="flex flex-wrap gap-2">
              {outfitColors.map((c) => (
                <OptionChip
                  key={c}
                  label={c}
                  selected={draft.outfitColor === c}
                  swatch={hexToCss(CHARACTER_COLORS[c] ?? 0x888888)}
                  onClick={() => update("outfitColor", c)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <p className="rounded-xl bg-accent-soft px-4 py-2 text-center font-body text-sm text-accent">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between">
        <Link href="/" className="font-body text-sm text-muted hover:text-text">
          ← Back
        </Link>
        <button
          onClick={begin}
          className="rounded-2xl bg-primary px-8 py-3.5 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105"
        >
          Begin your story
        </button>
      </div>
    </main>
  );
}
