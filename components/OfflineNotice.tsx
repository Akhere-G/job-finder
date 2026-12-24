"use client";

import { useSyncExternalStore } from "react";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function isOnline() {
  return navigator.onLine;
}

function assumeOnline() {
  return true;
}

export function OfflineNotice({ message }: { message: string }) {
  const online = useSyncExternalStore(subscribe, isOnline, assumeOnline);
  if (online) return null;

  return (
    <Banner
      tone="error"
      actions={
        <Button
          size="sm"
          type="button"
          onClick={() => window.location.reload()}
        >
          Retry
        </Button>
      }
    >
      <p>{message}</p>
    </Banner>
  );
}
