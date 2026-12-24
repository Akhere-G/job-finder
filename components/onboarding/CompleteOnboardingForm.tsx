"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Controller, useForm } from "react-hook-form";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/auth/SubmitButton";
import TextLink from "@/components/auth/TextLink";
import { useFocusOnChange } from "@/components/auth/useFocusOnChange";
import AuthPanel from "@/components/auth/AuthPanel";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  clearOnboardingDraft,
  readOnboardingDraft,
  type OnboardingDraft,
} from "@/lib/accounts/onboarding-draft";
import { profileInputSchema } from "@/lib/accounts/profile-input";
import type { FieldDetail } from "@/lib/api/respond";
import type { SearchCriteria } from "@/lib/search/criteria";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import { parseSearchValues } from "@/lib/search/search-query";
import { useIsBrowser } from "./useIsBrowser";
import {
  postOnboarding,
  postSavedSearch,
  type RequestOutcome,
} from "./onboarding-requests";

type CareerValues = {
  summary: string;
  skills: TokenValue;
  yearsExperience: string;
};

type CareerField = keyof CareerValues;
type Choice = "career" | "already-onboarded";

const START_LABEL = "Start my search";
const SEARCHES_PATH = "/searches";
const ONBOARDING_PATH = "/onboarding";
const CAREER_FIELDS: readonly CareerField[] = [
  "summary",
  "skills",
  "yearsExperience",
];
const PROFILE_FIELD_PREFIX = "profile.";
const ONBOARDING_COMPLETE = "ONBOARDING_COMPLETE";
const INVALID_FIELD = "INVALID_FIELD";
const WHOLE_NUMBER = /^\d+$/;

const SAVE_FAILED_MESSAGE =
  "We couldn’t save your search. Your answers are kept here. Try again.";
const UNAVAILABLE_MESSAGE =
  "Couldn’t reach BuzzScout. Check your connection and try again. Your answers are kept here.";

function isCareerField(field: string): field is CareerField {
  return CAREER_FIELDS.some((name) => name === field);
}

function readYears(text: string): number | string | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : trimmed;
}

function toProfileRequest({ summary, skills, yearsExperience }: CareerValues) {
  return {
    summary,
    skills: tokensWithDraft(skills),
    yearsExperience: readYears(yearsExperience),
  };
}

function profileFieldOf(field: string): string {
  return field.startsWith(PROFILE_FIELD_PREFIX)
    ? field.slice(PROFILE_FIELD_PREFIX.length)
    : field;
}

function UsableDraftMissing() {
  return (
    <AuthPanel>
      <h2 className="text-2xl leading-tight font-bold tracking-tight">
        We couldn’t find your search answers
      </h2>
      <p className="text-muted">
        Answer the four short questions again and we’ll set up your first
        search.
      </p>
      <div>
        <TextLink href={ONBOARDING_PATH}>Set up your search</TextLink>
      </div>
    </AuthPanel>
  );
}

function CompleteOnboarding({
  draft,
  criteria,
}: {
  draft: OnboardingDraft;
  criteria: SearchCriteria;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice>("career");
  const [isBusy, setIsBusy] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [onboardingKey] = useState(() => crypto.randomUUID());
  const [anotherSearchKey] = useState(() => crypto.randomUUID());
  const isSending = useRef(false);
  const headingRef = useFocusOnChange(choice);
  const {
    control,
    register,
    setError,
    setFocus,
    clearErrors,
    getValues,
    formState,
  } = useForm<CareerValues>({
    defaultValues: {
      summary: "",
      skills: { tokens: criteria.skills ?? [], draft: "" },
      yearsExperience: draft.values.yearsExperience,
    },
  });
  const { errors } = formState;

  function showFieldErrors(details: FieldDetail[]): boolean {
    let firstField: CareerField | null = null;
    for (const { field, message } of details) {
      const name = profileFieldOf(field);
      if (!isCareerField(name)) continue;
      setError(name, { type: "server", message });
      firstField ??= name;
    }
    if (firstField) setFocus(firstField);
    return firstField !== null;
  }

  async function send(request: () => Promise<RequestOutcome>) {
    if (isSending.current) return;
    isSending.current = true;
    setIsBusy(true);
    setAlertMessage("");
    clearErrors();

    const outcome = await request();
    if (outcome.kind === "created") {
      clearOnboardingDraft();
      router.push(`/searches/${outcome.searchId}`);
      return;
    }

    if (outcome.kind === "unavailable") {
      setAlertMessage(UNAVAILABLE_MESSAGE);
    } else if (outcome.code === ONBOARDING_COMPLETE) {
      setChoice("already-onboarded");
    } else if (outcome.code === INVALID_FIELD) {
      showFieldErrors(outcome.details);
      setAlertMessage(outcome.details.map(({ message }) => message).join(" "));
    } else {
      setAlertMessage(SAVE_FAILED_MESSAGE);
    }
    isSending.current = false;
    setIsBusy(false);
  }

  function startSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const profile = profileInputSchema.safeParse(toProfileRequest(getValues()));
    if (!profile.success) {
      const details = profile.error.issues.map(({ path, message }) => ({
        field: String(path[0]),
        message,
      }));
      showFieldErrors(details);
      setAlertMessage(details.map(({ message }) => message).join(" "));
      return;
    }
    void send(() =>
      postOnboarding(onboardingKey, { criteria, profile: profile.data }),
    );
  }

  function saveAsAnotherSearch() {
    void send(() => postSavedSearch(anotherSearchKey, { criteria }));
  }

  function discard() {
    clearOnboardingDraft();
    router.push(SEARCHES_PATH);
  }

  const alert = alertMessage && (
    <p role="alert" className="rounded-lg border border-divider bg-accent p-3">
      {alertMessage}
    </p>
  );

  if (choice === "already-onboarded") {
    return (
      <AuthPanel>
        {alert}
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl leading-tight font-bold tracking-tight outline-none"
        >
          You’ve already set up BuzzScout
        </h2>
        <p className="text-muted">
          Your account already has a first search. Save these answers as another
          search, or discard them. Nothing changes until you choose.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="border-(--primary-border) px-6 font-semibold"
            disabled={isBusy}
            onClick={saveAsAnotherSearch}
          >
            Save as another search
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="font-semibold"
            disabled={isBusy}
            onClick={discard}
          >
            Discard
          </Button>
        </div>
      </AuthPanel>
    );
  }

  return (
    <form
      className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
      noValidate
      onSubmit={startSearch}
      onChange={() => clearErrors()}
    >
      {alert}
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl leading-tight font-bold tracking-tight outline-none"
      >
        Tell us about your background
      </h2>
      <FormField
        id="summary"
        label="Career summary (optional)"
        description="One or two sentences about your experience."
        error={errors.summary?.message}
      >
        {(props) => <Textarea {...register("summary")} {...props} />}
      </FormField>
      <Controller
        name="skills"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Skills (optional)"
            description="Enter a skill, then press Enter or choose Add skill."
            error={fieldState.error?.message}
          >
            {(props) => <TokenInput {...field} {...props} />}
          </FormField>
        )}
      />
      <FormField
        id="yearsExperience"
        label="Years of experience (optional)"
        error={errors.yearsExperience?.message}
      >
        {(props) => (
          <Input
            {...register("yearsExperience")}
            {...props}
            inputMode="numeric"
          />
        )}
      </FormField>
      <SubmitButton
        label={START_LABEL}
        busyLabel={START_LABEL}
        isBusy={isBusy}
      />
      <p role="status" className="sr-only">
        {isBusy ? "Starting your search…" : ""}
      </p>
    </form>
  );
}

export default function CompleteOnboardingForm() {
  const isBrowser = useIsBrowser();
  if (!isBrowser) return <p role="status">Loading your answers…</p>;

  const { draft } = readOnboardingDraft();
  const parsed = draft && parseSearchValues(draft.values);
  if (!draft || !parsed?.success) return <UsableDraftMissing />;

  return <CompleteOnboarding draft={draft} criteria={parsed.data} />;
}
