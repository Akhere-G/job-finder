"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { waitForRun } from "./wait-for-run";

const SLOW_RUN_MESSAGE =
  "This is taking longer than usual. Reload the page to check again.";

export function RunProgress({
  searchId,
  runId,
}: {
  searchId: string;
  runId: string;
}) {
  const router = useRouter();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    waitForRun(searchId, runId, () => cancelled).then((status) => {
      if (cancelled) return;
      if (status) router.refresh();
      else setIsSlow(true);
    });
    return () => {
      cancelled = true;
    };
  }, [searchId, runId, router]);

  return (
    <p role="status" className="text-sm text-muted [overflow-wrap:anywhere]">
      {isSlow ? SLOW_RUN_MESSAGE : ""}
    </p>
  );
}
