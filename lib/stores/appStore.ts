"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CharacterDraft } from "@/lib/schemas/character";

export type ThemeName = "light" | "dark" | "night";

interface AppState {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  /** Set once onboarding finishes; used to route between /onboarding and /play. */
  onboarded: boolean;
  completeOnboarding: () => void;
  /** Local draft of the player's character, persisted until Phase 01 syncs to DB. */
  characterDraft: CharacterDraft | null;
  setCharacterDraft: (draft: CharacterDraft) => void;
}

const THEMES: readonly ThemeName[] = ["light", "dark", "night"];

export function applyTheme(theme: ThemeName) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("luvia-theme", theme);
  } catch {
    /* storage unavailable */
  }
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      theme: "light",
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
      onboarded: false,
      completeOnboarding: () => set({ onboarded: true }),
      characterDraft: null,
      setCharacterDraft: (draft) => set({ characterDraft: draft }),
    }),
    {
      name: "luvia-app",
      partialize: (s) => ({
        theme: s.theme,
        onboarded: s.onboarded,
        characterDraft: s.characterDraft,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.theme ?? "light");
      },
    },
  ),
);

export { THEMES };
