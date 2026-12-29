import Link from "next/link";
import { BrandMark } from "@/components/brand/Logo";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <BrandMark size={56} />
      <h1 className="font-display text-2xl font-bold text-text">
        This path doesn&apos;t exist
      </h1>
      <p className="font-body text-muted">
        The little world only has so many rooms.
      </p>
      <Link
        href="/"
        className="rounded-2xl bg-primary px-6 py-3 font-display font-semibold text-white shadow-luvia-sm"
      >
        Back home
      </Link>
    </main>
  );
}
