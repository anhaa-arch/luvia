import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { BrandMark } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6 sm:py-12">
      <Suspense fallback={<BrandMark size={56} />}>
        <AuthForm mode="signup" />
      </Suspense>
    </main>
  );
}
