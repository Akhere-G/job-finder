"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Controller, useForm } from "react-hook-form";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/auth/SubmitButton";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FieldDetail } from "@/lib/api/respond";
import { tokensWithDraft } from "@/lib/search/search-field-options";
import {
  loadProfile,
  saveProfile,
  type LoadOutcome,
  type StoredProfile,
} from "./profile-requests";

type ProfileValues = {
  summary: string;
  skills: TokenValue;
  yearsExperience: string;
};

type ProfileField = keyof ProfileValues;

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "ready"; profile: StoredProfile | null };

const SAVE_LABEL = "Save profile";
const NO_PROFILE_VERSION = 0;
const PROFILE_FIELDS: readonly ProfileField[] = [
  "summary",
  "skills",
  "yearsExperience",
];
const WHOLE_NUMBER = /^\d+$/;

const SAVED_MESSAGE = "Profile saved";
const CONFLICT_MESSAGE =
  "Your profile changed elsewhere. Reload to see the latest version before saving.";
const SAVE_FAILED_MESSAGE =
  "We couldn’t save your profile. Your changes are kept here. Try again.";
const LOAD_FAILED_MESSAGE =
  "We couldn’t load your profile. Check your connection and try again.";

function isProfileField(field: string): field is ProfileField {
  return PROFILE_FIELDS.some((name) => name === field);
}

function toFormValues(profile: StoredProfile | null): ProfileValues {
  return {
    summary: profile?.summary ?? "",
    skills: { tokens: profile?.skills ?? [], draft: "" },
    yearsExperience: String(profile?.yearsExperience ?? ""),
  };
}

function readYears(text: string): number | string | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : trimmed;
}

function toProfileRequest(
  { summary, skills, yearsExperience }: ProfileValues,
  expectedVersion: number,
) {
  return {
    summary,
    skills: tokensWithDraft(skills),
    yearsExperience: readYears(yearsExperience),
    expectedVersion,
  };
}

function ProfileFields({
  initial,
  onReload,
}: {
  initial: StoredProfile | null;
  onReload: () => void;
}) {
  const [version, setVersion] = useState(
    initial?.version ?? NO_PROFILE_VERSION,
  );
  const [isBusy, setIsBusy] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [hasConflict, setHasConflict] = useState(false);
  const isSaving = useRef(false);
  const {
    control,
    register,
    reset,
    setError,
    setFocus,
    clearErrors,
    getValues,
    formState: { errors },
  } = useForm<ProfileValues>({ defaultValues: toFormValues(initial) });

  function showFieldErrors(details: FieldDetail[]) {
    let firstField: ProfileField | null = null;
    for (const { field, message } of details) {
      const name = field.split(".")[0];
      if (!isProfileField(name)) continue;
      setError(name, { type: "server", message });
      firstField ??= name;
    }
    if (firstField) setFocus(firstField);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving.current) return;
    isSaving.current = true;
    setIsBusy(true);
    setAlertMessage("");
    setSavedMessage("");
    setHasConflict(false);
    clearErrors();

    const outcome = await saveProfile(toProfileRequest(getValues(), version));
    if (outcome.kind === "saved") {
      setVersion(outcome.profile.version);
      reset(toFormValues(outcome.profile));
      setSavedMessage(SAVED_MESSAGE);
    } else if (outcome.kind === "conflict") {
      setHasConflict(true);
      setAlertMessage(CONFLICT_MESSAGE);
    } else if (outcome.kind === "rejected") {
      showFieldErrors(outcome.details);
      setAlertMessage(outcome.details.map(({ message }) => message).join(" "));
    } else {
      setAlertMessage(SAVE_FAILED_MESSAGE);
    }
    isSaving.current = false;
    setIsBusy(false);
  }

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={save}
      onChange={() => clearErrors()}
    >
      {alertMessage && (
        <p
          role="alert"
          className="rounded-lg border border-divider bg-accent p-3"
        >
          {alertMessage}
        </p>
      )}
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
      {hasConflict && (
        <Button type="button" variant="secondary" onClick={onReload}>
          Reload
        </Button>
      )}
      <SubmitButton label={SAVE_LABEL} busyLabel={SAVE_LABEL} isBusy={isBusy} />
      <p role="status">{savedMessage}</p>
    </form>
  );
}

function toLoadState(outcome: LoadOutcome): LoadState {
  if (outcome.kind === "loaded") {
    return { kind: "ready", profile: outcome.profile };
  }
  if (outcome.kind === "missing") return { kind: "ready", profile: null };
  return { kind: "unavailable" };
}

export default function ProfileForm() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let isCurrent = true;
    void loadProfile().then((outcome) => {
      if (isCurrent) setState(toLoadState(outcome));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  async function reload() {
    setState({ kind: "loading" });
    setState(toLoadState(await loadProfile()));
  }

  if (state.kind === "loading") {
    return <p role="status">Loading your profile…</p>;
  }

  if (state.kind === "unavailable") {
    return (
      <div className="grid justify-items-start gap-3">
        <p
          role="alert"
          className="rounded-lg border border-divider bg-accent p-3"
        >
          {LOAD_FAILED_MESSAGE}
        </p>
        <Button type="button" variant="secondary" onClick={() => void reload()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-1 text-muted">
        <p>Editing your profile does not change your saved searches.</p>
        {state.profile === null && (
          <p>Nothing is saved yet. Your profile is created when you save.</p>
        )}
      </div>
      <ProfileFields initial={state.profile} onReload={() => void reload()} />
    </div>
  );
}
