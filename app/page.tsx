import { BrandWordmark } from "@/components/brand/Logo";
import Link from "next/link";

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-16">
      {/* Soft dreamy blobs */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-blush/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-brand-lavender/30 blur-3xl" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-brand-butter/25 blur-3xl" />

      <div className="relative flex flex-col items-center gap-8 text-center">
        <BrandWordmark className="w-72 drop-shadow-sm sm:w-96" />
        <p className="max-w-md font-body text-lg text-muted">
          A little illustrated world for two — a shared home, a shared
          garden, and letters left on the doorstep.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/play"
            className="rounded-2xl bg-primary px-8 py-3.5 font-display text-lg font-semibold text-white shadow-luvia transition hover:brightness-105"
          >
            Enter LUVIA
          </Link>
          <Link
            href="/signup"
            className="rounded-2xl border-2 border-border bg-surface px-8 py-3.5 font-display text-lg font-semibold text-text transition hover:border-primary"
          >
            Create your world
          </Link>
        </div>
        <p className="font-body text-xs text-muted">
          Best played with someone you love · Works on desktop & mobile
        </p>
      </div>
    </main>
  );
}
