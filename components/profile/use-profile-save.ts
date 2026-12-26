"use client";

import { useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { HomeTownOption } from "./home-town-options";
import { toFormFieldErrors, type FormFieldError } from "./profile-field-errors";
import {
  homeTownLabel,
  toFormValues,
  toProfileRequest,
  type ProfileValues,
} from "./profile-form-values";
import { saveProfile, type StoredProfile } from "./profile-requests";
import { lookupIn } from "./ProfileSections";

const NO_PROFILE_VERSION = 0;
const CONFLICT_MESSAGE =
  "Your profile changed somewhere else. Reload to see the latest version before saving.";
const SAVE_FAILED_MESSAGE =
  "We couldn’t save your profile. Your changes are kept here. Try again.";

function savedHomeTownOption(profile: StoredProfile | null): HomeTownOption[] {
  if (!profile?.homeTown) return [];
  return [
    { key: profile.homeTown.key, label: homeTownLabel(profile.homeTown) },
  ];
}

export type ProfileSaveResult = "saved" | "rejected" | "failed";

export function useProfileSave({
  form,
  initial,
  homeTowns,
  completeOnboarding = false,
}: {
  form: UseFormReturn<ProfileValues>;
  initial: StoredProfile | null;
  homeTowns: readonly HomeTownOption[];
  completeOnboarding?: boolean;
}) {
  const [version, setVersion] = useState(
    initial?.version ?? NO_PROFILE_VERSION,
  );
  const [summary] = useState(initial?.summary ?? null);
  const [savedHomeTown, setSavedHomeTown] = useState(
    savedHomeTownOption(initial),
  );
  const [isBusy, setIsBusy] = useState(false);
  const [problems, setProblems] = useState<FormFieldError[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [alertMessage, setAlertMessage] = useState("");
  const [hasConflict, setHasConflict] = useState(false);
  const isSaving = useRef(false);

  function showProblems(details: Parameters<typeof toFormFieldErrors>[0]) {
    const mapped = toFormFieldErrors(details);
    for (const problem of mapped) {
      form.setError(problem.name, {
        type: "server",
        message: problem.message,
      });
    }
    setProblems(mapped);
    setAttempt((count) => count + 1);
    return mapped;
  }

  async function save(): Promise<{
    result: ProfileSaveResult;
    problems: FormFieldError[];
  }> {
    if (isSaving.current) return { result: "failed", problems: [] };
    isSaving.current = true;
    setIsBusy(true);
    setAlertMessage("");
    setHasConflict(false);
    setProblems([]);
    form.clearErrors();

    const request = toProfileRequest(form.getValues(), {
      summary,
      expectedVersion: version,
      lookupHomeTown: lookupIn([...savedHomeTown, ...homeTowns]),
    });
    const outcome = await saveProfile(
      completeOnboarding ? { ...request, completeOnboarding: true } : request,
    );
    isSaving.current = false;
    setIsBusy(false);
    if (outcome.kind === "saved") {
      setVersion(outcome.profile.version);
      setSavedHomeTown(savedHomeTownOption(outcome.profile));
      form.reset(toFormValues(outcome.profile));
      return { result: "saved", problems: [] };
    }
    if (outcome.kind === "conflict") {
      setHasConflict(true);
      setAlertMessage(CONFLICT_MESSAGE);
      return { result: "failed", problems: [] };
    }
    if (outcome.kind === "rejected") {
      return { result: "rejected", problems: showProblems(outcome.details) };
    }
    setAlertMessage(SAVE_FAILED_MESSAGE);
    return { result: "failed", problems: [] };
  }

  return { save, isBusy, problems, attempt, alertMessage, hasConflict };
}
