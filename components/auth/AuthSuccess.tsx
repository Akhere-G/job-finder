"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { AuthMode } from "./auth-values";

export default function AuthSuccess({
  mode,
  email,
  destination,
}: {
  mode: AuthMode;
  email: string;
  destination: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div
      role="status"
      className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
    >
      <div className="grid size-11 place-items-center rounded-full border border-divider bg-accent">
        <Check aria-hidden="true" />
      </div>
      <div className="grid gap-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold">
          {mode === "sign-up" ? "Account created" : "Signed in"}
        </h2>
        <p>Taking you to your searches…</p>
        {mode === "sign-up" && (
          <p className="text-sm wrap-anywhere text-muted">
            We’ve sent a verification email to <strong>{email}</strong>. You
            don’t need to verify it to carry on.
          </p>
        )}
      </div>
      <Button
        asChild
        className="w-full border-(--primary-border) px-6 font-semibold"
      >
        <Link href={destination}>Continue</Link>
      </Button>
    </div>
  );
}
