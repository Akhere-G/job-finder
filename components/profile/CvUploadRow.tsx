"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import CvReader from "./CvReader";

const FILLED_MESSAGE =
  "We filled in what we found in your CV. Check it, then save your profile.";

export default function CvUploadRow({
  onSuggestion,
}: {
  onSuggestion: (suggestion: CvSuggestion) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="mb-9 grid gap-4 rounded-lg bg-primary-wash p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="font-semibold">Update everything from a CV.</span> We
          read it in memory and never store the file.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((open) => !open)}
        >
          Upload CV
        </Button>
      </div>
      <div id={panelId} hidden={!isOpen}>
        <CvReader onSuggestion={onSuggestion} filledMessage={FILLED_MESSAGE} />
      </div>
    </div>
  );
}
