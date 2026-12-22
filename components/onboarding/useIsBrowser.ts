import { useSyncExternalStore } from "react";

function subscribeToNothing() {
  return () => undefined;
}

export function useIsBrowser(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}
