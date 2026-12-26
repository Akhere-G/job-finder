"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { authClient } from "@/lib/auth/client";

const itemClass =
  "flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-start no-underline hover:bg-primary-wash disabled:cursor-not-allowed disabled:opacity-55";

function initialOf(email: string): string {
  return email.charAt(0).toUpperCase();
}

export default function AccountMenu({ email }: { email: string }) {
  const router = useRouter();
  const popupId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    function closeOnOutsidePress(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && containerRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, [isOpen]);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !isOpen) return;
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  async function signOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setSignOutFailed(false);
    const { error } = await authClient.signOut();
    setIsSigningOut(false);
    if (error) return setSignOutFailed(true);
    setIsOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={containerRef} onKeyDown={closeOnEscape}>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Account menu"
        aria-expanded={isOpen}
        aria-controls={popupId}
        onClick={() => setIsOpen((open) => !open)}
        className="border-divider bg-primary-soft inline-flex size-11 cursor-pointer items-center justify-center rounded-full border font-bold"
      >
        {initialOf(email)}
      </button>
      {isOpen && (
        <div
          id={popupId}
          className="border-divider bg-surface absolute end-4 top-full z-10 mt-1 w-max max-w-[calc(100%-2rem)] min-w-50 rounded-[0.625rem] border p-1.5 shadow-[0_4px_12px_rgb(33_27_18/0.1)] sm:end-8"
        >
          <p className="text-muted mx-3 mt-1.5 mb-2 text-[0.8125rem] wrap-anywhere">
            Signed in as {email}
          </p>
          <Link
            href="/notifications"
            className={itemClass}
            onClick={() => setIsOpen(false)}
          >
            Notifications
          </Link>
          <Link
            href="/profile"
            className={itemClass}
            onClick={() => setIsOpen(false)}
          >
            Profile
          </Link>
          <Link
            href="/settings"
            className={itemClass}
            onClick={() => setIsOpen(false)}
          >
            Settings
          </Link>
          <Link
            href="/privacy"
            className={itemClass}
            onClick={() => setIsOpen(false)}
          >
            Privacy
          </Link>
          <button
            type="button"
            className={itemClass}
            disabled={isSigningOut}
            onClick={signOut}
          >
            Sign out
          </button>
          {signOutFailed && (
            <p role="alert" className="px-3 pb-2 text-sm">
              Couldn’t sign you out. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
