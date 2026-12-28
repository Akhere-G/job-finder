"use client";

import Link from "next/link";
import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import { importCv } from "./cv-import-requests";

const CV_FILE_TYPES =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const READING_MESSAGE = "Reading your CV…";
const NO_FILE_MESSAGE = "Choose a PDF or Word file.";
const NO_CONSENT_MESSAGE = "Tick the box to let us read your CV.";

type ReaderState =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "filled" }
  | { kind: "failed"; message: string };

export default function CvReader({
  onSuggestion,
  filledMessage,
  failureActions,
}: {
  onSuggestion: (suggestion: CvSuggestion) => void;
  filledMessage: string;
  failureActions?: ReactNode;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [hasConsent, setHasConsent] = useState(false);
  const [fileError, setFileError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [state, setState] = useState<ReaderState>({ kind: "idle" });
  const isReading = useRef(false);
  const readerId = useId();
  const consentErrorId = `${readerId}-consent-error`;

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
    setState({ kind: "filled" });
    onSuggestion(outcome.suggestion);
  }

  return (
    <div className="grid gap-4">
      <FormField
        id={`${readerId}-file`}
        label="CV file"
        description="PDF or Word, up to 5 MB."
        error={fileError || undefined}
      >
        {(props) => (
          <Input
            {...props}
            type="file"
            accept={CV_FILE_TYPES}
            onChange={chooseFile}
            className="max-w-md cursor-pointer text-sm"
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
      {state.kind === "failed" ? (
        <div role="alert" className="grid gap-2">
          <p className="text-sm text-error">{state.message}</p>
          {failureActions}
        </div>
      ) : null}
      <p role="status" className="text-sm text-muted">
        {state.kind === "reading" ? READING_MESSAGE : null}
        {state.kind === "filled" ? filledMessage : null}
      </p>
    </div>
  );
}
