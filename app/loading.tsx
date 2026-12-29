import { BrandMark } from "@/components/brand/Logo";

export default function Loading() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6">
      <div className="animate-luvia-float">
        <BrandMark size={72} />
      </div>
      <p className="font-display text-lg font-semibold text-muted animate-luvia-pulse">
        Warming up your little world…
      </p>
    </main>
  );
}
