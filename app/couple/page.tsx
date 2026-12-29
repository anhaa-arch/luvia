import type { Metadata } from "next";
import { Suspense } from "react";
import { CoupleClient } from "@/components/couple/CoupleClient";
import { BrandMark } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Your person" };

export default function CouplePage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center">
          <BrandMark size={64} />
        </main>
      }
    >
      <CoupleClient />
    </Suspense>
  );
}
