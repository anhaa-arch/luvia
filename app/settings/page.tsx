"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand/Logo";
import { THEMES, useAppStore, type ThemeName } from "@/lib/stores/appStore";
import { getSupabaseBrowser } from "@/lib/supabase/client";

const THEME_LABELS: Record<ThemeName, string> = {
  light: "Daylight",
  dark: "Dusk",
  night: "Dreamy night",
};

export default function SettingsPage() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  async function signOut() {
    await getSupabaseBrowser().auth.signOut();
    router.push("/");
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex items-center gap-3">
        <BrandMark size={40} />
        <h1 className="font-display text-2xl font-bold text-text">Settings</h1>
      </header>

      <section className="flex flex-col gap-3 rounded-3xl border border-border bg-surface p-6 shadow-luvia">
        <h2 className="font-display text-lg font-semibold text-text">
          World lighting
        </h2>
        <p className="font-body text-sm text-muted">
          Changes the mood of menus and the game world.
        </p>
        <div className="mt-2 flex gap-2">
          {THEMES.map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={`flex-1 rounded-2xl border-2 px-3 py-3 font-display text-sm font-semibold transition ${
                theme === t
                  ? "border-primary bg-primary-soft text-text"
                  : "border-border bg-bg text-muted hover:border-primary/50"
              }`}
            >
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border border-border bg-surface p-6 shadow-luvia">
        <h2 className="font-display text-lg font-semibold text-text">Account</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/onboarding"
            className="flex-1 rounded-2xl border border-border bg-bg px-4 py-3 text-center font-display font-semibold text-text hover:border-primary"
          >
            Edit character
          </Link>
          <button
            onClick={signOut}
            className="flex-1 rounded-2xl bg-accent-soft px-4 py-3 font-display font-semibold text-accent"
          >
            Sign out
          </button>
        </div>
      </section>

      <Link href="/play" className="text-center font-body text-sm text-muted hover:text-text">
        ← Back to your world
      </Link>
    </main>
  );
}
