"use client";

import { useEffect, useRef } from "react";
import { SEARCH_PAGE_SIZE } from "@/lib/search/result-view";

export function ResultsFocus({ page }: { page: number }) {
  const previousPage = useRef(page);

  useEffect(() => {
    const grew = page > previousPage.current;
    previousPage.current = page;
    if (!grew) return;
    document.getElementById(`result-${(page - 1) * SEARCH_PAGE_SIZE}`)?.focus();
  }, [page]);

  return null;
}
