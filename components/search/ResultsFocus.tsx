"use client";

import { useEffect, useRef } from "react";

export const RESULTS_HEADING_ID = "search-results-heading";

export function ResultsFocus({ page }: { page: number }) {
  const previousPage = useRef(page);

  useEffect(() => {
    const changed = page !== previousPage.current;
    previousPage.current = page;
    if (!changed) return;
    document.getElementById(RESULTS_HEADING_ID)?.focus();
  }, [page]);

  return null;
}
