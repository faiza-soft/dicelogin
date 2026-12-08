import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AuthCard from "@/features/auth/AuthCard";
import SignupForm from "@/features/auth/SignupForm";

export const metadata: Metadata = {
  title: "Create your free account",
  description: "Sign up for DiceLogin free: separate browser profiles, each with its own fingerprint, proxy and cookies, shared safely with your team.",
};

export default function SignupPage() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="Separate browser profiles, each with its own fingerprint and proxy."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthCard>
  );
}
