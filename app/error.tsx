"use client";

import { BrandMark } from "@/components/brand/Logo";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <BrandMark size={56} />
      <h1 className="font-display text-2xl font-bold text-text">
        A little hiccup
      </h1>
      <p className="max-w-sm font-body text-muted">
        Something drifted off course. Your world is safe — try again.
      </p>
      <button
        onClick={reset}
        className="rounded-2xl bg-primary px-6 py-3 font-display font-semibold text-white shadow-luvia-sm"
      >
        Try again
      </button>
    </main>
  );
}
