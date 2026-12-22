"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { postSavedSearch } from "@/components/onboarding/onboarding-requests";
import { Button } from "@/components/ui/button";
import type { SearchCriteria } from "@/lib/search/criteria";
import { searchHref } from "@/lib/search/search-query";

const LABEL = "Save this search";
const SAVE_FAILED_MESSAGE = "We couldn’t save this search. Try again.";

export function SaveSearchLink({
  criteria,
  signedIn,
}: {
  criteria: SearchCriteria;
  signedIn: boolean;
}) {
  const router = useRouter();
  const idempotencyKey = useRef(crypto.randomUUID());
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  if (!signedIn) {
    const next = new URLSearchParams({
      next: searchHref("/searches/new", criteria),
    });
    return (
      <Link
        className="inline-flex min-h-11 items-center underline underline-offset-4"
        href={`/sign-in?${next}`}
      >
        {LABEL}
      </Link>
    );
  }

  async function save() {
    setIsSaving(true);
    setMessage("");
    const outcome = await postSavedSearch(idempotencyKey.current, { criteria });
    if (outcome.kind === "created") {
      return router.push(`/searches/${outcome.searchId}`);
    }
    setIsSaving(false);
    setMessage(SAVE_FAILED_MESSAGE);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        className="underline underline-offset-4"
        disabled={isSaving}
        onClick={save}
      >
        {LABEL}
      </Button>
      <span role="status" className="text-sm text-muted">
        {message}
      </span>
    </span>
  );
}
