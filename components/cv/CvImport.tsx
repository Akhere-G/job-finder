"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useFormContext } from "react-hook-form";
import type { TokenValue } from "@/components/search/TokenInput";
import {
  loadProfile,
  saveProfile,
} from "@/components/settings/profile-requests";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { SearchRoleValues } from "@/lib/search/search-query";
import { CvImportNotice } from "./CvImportNotice";
import { readCv, type CvSuggestionResult } from "./cv-requests";
import {
  CvSuggestionReview,
  type AppliedCv,
  type ProfileChoice,
} from "./CvSuggestionReview";

export type CvImportOptions = { signedIn: boolean };

type CvFillableValues = {
  roles: SearchRoleValues[];
  skills: TokenValue;
  location: string;
  workMode: string;
};

const FILE_MESSAGE = "Choose a PDF or Word (.docx) file.";
const CONSENT_MESSAGE = "Confirm that you understand how your CV is read.";
const NO_PROFILE_VERSION = 0;
const PROFILE_UPDATED = "Profile updated.";
const PROFILE_CONFLICT =
  "Your profile changed elsewhere, so it wasn’t updated. Your search was still filled in.";
const PROFILE_FAILED =
  "We couldn’t update your Profile. Your search was still filled in.";

type ProfileOutcome = "updated" | "conflict" | "failed" | null;

async function updateProfile(choice: ProfileChoice): Promise<ProfileOutcome> {
  const loaded = await loadProfile();
  if (loaded.kind === "unavailable") return "failed";
  const stored = loaded.kind === "loaded" ? loaded.profile : null;
  const outcome = await saveProfile({
    summary: stored?.summary ?? null,
    skills: choice.skills,
    yearsExperience: choice.yearsExperience ?? stored?.yearsExperience ?? null,
    expectedVersion: stored?.version ?? NO_PROFILE_VERSION,
  });
  if (outcome.kind === "saved") return "updated";
  if (outcome.kind === "conflict") return "conflict";
  return "failed";
}

export function CvImport({ signedIn }: CvImportOptions) {
  const fileId = useId();
  const consentId = useId();
  const { setValue, setFocus } = useFormContext<CvFillableValues>();
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [fileError, setFileError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState("");
  const [suggestion, setSuggestion] = useState<CvSuggestionResult | null>(null);
  const focusAfterApply = useRef<"roles.0.title" | "skills" | null>(null);
  const [profileOutcome, setProfileOutcome] = useState<ProfileOutcome>(null);

  useEffect(() => {
    if (suggestion || !focusAfterApply.current) return;
    setFocus(focusAfterApply.current);
    focusAfterApply.current = null;
  }, [suggestion, setFocus]);

  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missingFile = file === null;
    setFileError(missingFile ? FILE_MESSAGE : "");
    setConsentError(consent ? "" : CONSENT_MESSAGE);
    if (missingFile || !consent) return;

    setIsReading(true);
    setFailure("");
    setProfileOutcome(null);
    setStatus("Reading your CV…");
    const outcome = await readCv(file);
    setIsReading(false);
    if (outcome.kind === "failed") {
      setStatus("");
      setFailure(outcome.message);
      return;
    }
    setStatus("");
    setSuggestion(outcome.suggestion);
  }

  async function apply(applied: AppliedCv) {
    const options = { shouldDirty: true, shouldValidate: false };
    if (applied.roles) setValue("roles", applied.roles, options);
    setValue("skills", { tokens: applied.skills, draft: "" }, options);
    if (applied.location) setValue("location", applied.location, options);
    if (applied.workMode) setValue("workMode", applied.workMode, options);
    focusAfterApply.current = applied.roles ? "roles.0.title" : "skills";
    setSuggestion(null);
    setStatus("Your search was filled in. Check it, then search.");
    if (applied.profile)
      setProfileOutcome(await updateProfile(applied.profile));
  }

  function discard() {
    setSuggestion(null);
    setStatus("Nothing was changed.");
  }

  return (
    <details className="group rounded-lg border border-divider bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2.5 px-3 py-1 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        Fill from your CV
        <span className="text-muted group-open:hidden">Show</span>
        <span className="hidden text-muted group-open:inline">Hide</span>
      </summary>
      <div className="grid gap-4 border-t border-divider p-3">
        {suggestion ? (
          <CvSuggestionReview
            suggestion={suggestion}
            signedIn={signedIn}
            onApply={apply}
            onDiscard={discard}
          />
        ) : (
          <form
            aria-label="Read your CV"
            className="grid gap-4"
            noValidate
            aria-busy={isReading}
            onSubmit={read}
          >
            <CvImportNotice />
            <div className="grid gap-1.5">
              <label htmlFor={fileId} className="text-sm font-semibold">
                Your CV (PDF or .docx)
              </label>
              <Input
                id={fileId}
                type="file"
                accept=".pdf,.docx"
                aria-invalid={fileError ? true : undefined}
                aria-describedby={fileError ? `${fileId}-error` : undefined}
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setFileError("");
                }}
              />
              {fileError && (
                <FieldError id={`${fileId}-error`} role={undefined}>
                  {fileError}
                </FieldError>
              )}
            </div>
            <div className="grid gap-1.5">
              <div className="flex items-start gap-3">
                <Checkbox
                  id={consentId}
                  className="mt-0.5"
                  checked={consent}
                  aria-invalid={consentError ? true : undefined}
                  aria-describedby={
                    consentError ? `${consentId}-error` : undefined
                  }
                  onChange={(event) => {
                    setConsent(event.target.checked);
                    setConsentError("");
                  }}
                />
                <label
                  htmlFor={consentId}
                  className="min-w-0 text-sm leading-6"
                >
                  I understand an AI service reads my CV to suggest criteria,
                  and my CV may include sensitive details.
                </label>
              </div>
              {consentError && (
                <FieldError id={`${consentId}-error`} role={undefined}>
                  {consentError}
                </FieldError>
              )}
            </div>
            {failure && (
              <Banner tone="error">
                <p>{failure}</p>
              </Banner>
            )}
            <div>
              <Button type="submit" variant="secondary" disabled={isReading}>
                Read my CV
              </Button>
            </div>
          </form>
        )}
        <p role="status" className="text-sm text-muted">
          {status}
          {profileOutcome === "updated" && <span> {PROFILE_UPDATED}</span>}
        </p>
        {(profileOutcome === "conflict" || profileOutcome === "failed") && (
          <Banner
            tone="error"
            actions={
              <Link
                href="/settings"
                className="text-sm font-semibold underline underline-offset-4"
              >
                Open Profile
              </Link>
            }
          >
            <p>
              {profileOutcome === "conflict"
                ? PROFILE_CONFLICT
                : PROFILE_FAILED}
            </p>
          </Banner>
        )}
      </div>
    </details>
  );
}
