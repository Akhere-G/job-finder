"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { authClient } from "@/lib/auth/client";

const itemClass =
  "flex min-h-11 w-full items-center rounded-md px-3 text-start text-sm font-semibold hover:bg-background";

export default function AccountMenu() {
  const router = useRouter();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    function closeOnOutsidePress(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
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
    <div
      ref={containerRef}
      className="relative ms-auto"
      onKeyDown={closeOnEscape}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen((open) => !open)}
        className="hover:bg-background aria-expanded:bg-accent inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold"
      >
        Account
      </button>
      {isOpen && (
        <div
          id={menuId}
          className="border-divider bg-surface absolute end-0 top-full z-10 mt-1 grid min-w-44 gap-1 rounded-md border p-1 shadow-md"
        >
          <Link
            href="/settings"
            className={itemClass}
            onClick={() => setIsOpen(false)}
          >
            Settings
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
