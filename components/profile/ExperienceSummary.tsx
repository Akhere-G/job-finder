"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { deriveExperience } from "@/lib/domain/derive-experience";
import type { KnownSeniority } from "@/lib/domain/scoring/seniority-fit";
import { pluralYears } from "@/lib/domain/plural-years";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import { toExperiencePeriods, type ProfileValues } from "./profile-form-values";

const BAND_LABELS: Record<KnownSeniority, string> = {
  intern: "intern",
  junior: "junior",
  mid: "mid-level",
  senior: "senior",
  lead: "lead",
};

export default function ExperienceSummary() {
  const { control } = useFormContext<ProfileValues>();
  const [experiences, targetRoles] = useWatch({
    control,
    name: ["experiences", "targetRoles"],
  });
  const derived = deriveExperience(
    toExperiencePeriods(experiences),
    tokensWithDraft(targetRoles),
    new Date(),
  );

  if (derived.band === null) {
    return (
      <p className="mb-5 text-sm text-muted">
        Add your roles to work out your years and level. Paid work counts most
        in matching.
      </p>
    );
  }

  const total =
    derived.totalYears === 0
      ? "Less than a year in total"
      : `About ${pluralYears(derived.totalYears)} in total`;
  return (
    <p className="mb-5 text-sm text-muted" aria-live="polite">
      {total}, worked out from your dates. Your level for matching:{" "}
      <b className="text-foreground">{BAND_LABELS[derived.band]}</b>.
    </p>
  );
}
