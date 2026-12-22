"use client";

import { useRouter } from "next/navigation";
import { SavedJobsImport } from "@/components/applications/SavedJobsImport";

export function SavedJobsImportOffer() {
  const router = useRouter();
  return <SavedJobsImport autoOpen={false} onImported={router.refresh} />;
}
