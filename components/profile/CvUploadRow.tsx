"use client";

import Link from "next/link";
import { useId, useRef, useState, type ChangeEvent } from "react";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import { importCv } from "./cv-import-requests";

const CV_FILE_TYPES =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const READING_MESSAGE = "Reading your CV…";
const FILLED_MESSAGE =
  "We filled in what we found in your CV. Check it, then save your profile.";
const NO_FILE_MESSAGE = "Choose a PDF or Word file.";
const NO_CONSENT_MESSAGE = "Tick the box to let us read your CV.";

type RowState =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "filled" }
  | { kind: "failed"; message: string };

export default function CvUploadRow({
  onSuggestion,
}: {
  onSuggestion: (suggestion: CvSuggestion) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [hasConsent, setHasConsent] = useState(false);
  const [fileError, setFileError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [state, setState] = useState<RowState>({ kind: "idle" });
  const isReading = useRef(false);
  const panelId = useId();
  const consentErrorId = `${panelId}-consent-error`;

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setFileError("");
  }

  function changeConsent(event: ChangeEvent<HTMLInputElement>) {
    setHasConsent(event.target.checked);
    setConsentError("");
  }

  async function readCv() {
    if (isReading.current) return;
    setFileError(file ? "" : NO_FILE_MESSAGE);
    setConsentError(hasConsent ? "" : NO_CONSENT_MESSAGE);
    if (!file || !hasConsent) return;
    isReading.current = true;
    setState({ kind: "reading" });
    const outcome = await importCv(file);
    isReading.current = false;
    if (outcome.kind === "failed") {
      setState({ kind: "failed", message: outcome.message });
      return;
    }
    onSuggestion(outcome.suggestion);
    setState({ kind: "filled" });
  }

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
      <div id={panelId} hidden={!isOpen} className="grid gap-4">
        <FormField
          id={`${panelId}-file`}
          label="CV file"
          description="PDF or Word, up to 5 MB."
          error={fileError || undefined}
        >
          {(props) => (
            <input
              {...props}
              type="file"
              accept={CV_FILE_TYPES}
              onChange={chooseFile}
              className="min-h-11 text-sm"
            />
          )}
        </FormField>
        <div className="grid gap-1.5">
          <label className="flex items-start gap-2.5">
            <Checkbox
              checked={hasConsent}
              onChange={changeConsent}
              aria-invalid={consentError ? true : undefined}
              aria-describedby={consentError ? consentErrorId : undefined}
              className="mt-0.5"
            />
            <span>
              I agree that my CV is read by an AI model to suggest these fields.
              It is not stored.
            </span>
          </label>
          {consentError ? (
            <p id={consentErrorId} className="text-sm text-error">
              {consentError}
            </p>
          ) : null}
          <Link
            href="/privacy#cv-import"
            className="w-fit text-sm underline underline-offset-4"
          >
            How we handle your CV
          </Link>
        </div>
        <div>
          <Button
            type="button"
            size="sm"
            aria-disabled={state.kind === "reading"}
            onClick={() => void readCv()}
          >
            Read my CV
          </Button>
        </div>
      </div>
      {state.kind === "failed" ? (
        <p role="alert" className="text-sm text-error">
          {state.message}
        </p>
      ) : null}
      <p role="status" className="text-sm text-muted">
        {state.kind === "reading" ? READING_MESSAGE : null}
        {state.kind === "filled" ? FILLED_MESSAGE : null}
      </p>
    </div>
  );
}
