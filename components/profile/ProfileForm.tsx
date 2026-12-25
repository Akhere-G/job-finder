"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
} from "react-hook-form";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/auth/SubmitButton";
import { ErrorSummary } from "@/components/search/ErrorSummary";
import TokenInput from "@/components/search/TokenInput";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { PageCard, PageCardSection } from "@/components/ui/page-card";
import { MAX_DISTANCE_MILES_OPTIONS } from "@/lib/domain/profile-limits";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import { applyCvSuggestion } from "./apply-cv-suggestion";
import CvUploadRow from "./CvUploadRow";
import ExperienceList from "./ExperienceList";
import { loadHomeTownOptions, type HomeTownOption } from "./home-town-options";
import ProjectList from "./ProjectList";
import { toFormFieldErrors, type FormFieldError } from "./profile-field-errors";
import {
  homeTownLabel,
  NO_DISTANCE,
  toFormValues,
  toProfileRequest,
  type ProfileValues,
  type WorkModeValue,
} from "./profile-form-values";
import { saveProfile, type StoredProfile } from "./profile-requests";

const NO_PROFILE_VERSION = 0;
const HOME_TOWN_LIST_ID = "home-town-options";
const SAVE_LABEL = "Save profile";
const SAVED_MESSAGE = "Profile saved";
const CONFLICT_MESSAGE =
  "Your profile changed somewhere else. Reload to see the latest version before saving.";
const SAVE_FAILED_MESSAGE =
  "We couldn’t save your profile. Your changes are kept here. Try again.";

const WORK_MODE_OPTIONS: readonly { value: WorkModeValue; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "in-office", label: "In office" },
];

function useHomeTownOptions() {
  const [options, setOptions] = useState<HomeTownOption[]>([]);
  useEffect(() => {
    let isCurrent = true;
    void loadHomeTownOptions().then((loaded) => {
      if (isCurrent) setOptions(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, []);
  return options;
}

function useProfileFormContext() {
  return useFormContext<ProfileValues>();
}

function savedHomeTownOption(profile: StoredProfile | null) {
  if (!profile?.homeTown) return [];
  return [
    { key: profile.homeTown.key, label: homeTownLabel(profile.homeTown) },
  ];
}

function lookupIn(options: readonly HomeTownOption[]) {
  const byLabel = new Map<string, string>();
  for (const option of options) {
    byLabel.set(option.label.toLowerCase(), option.key);
  }
  return (label: string) => byLabel.get(label.toLowerCase()) ?? null;
}

function LookingForSection({
  homeTowns,
}: {
  homeTowns: readonly HomeTownOption[];
}) {
  const {
    control,
    register,
    formState: { errors },
  } = useProfileFormContext();

  return (
    <PageCardSection heading="What you're looking for">
      <div className="grid gap-5">
        <Controller
          name="targetRoles"
          control={control}
          render={({ field, fieldState }) => (
            <FormField
              id={field.name}
              label="Target roles"
              description="Up to 5 job titles. Press Enter or choose Add role."
              error={fieldState.error?.message}
            >
              {(props) => <TokenInput {...field} {...props} item="role" />}
            </FormField>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <FormField
              id="minimumPay"
              label="Minimum pay"
              description="In pounds. Leave blank for any pay."
              error={errors.minimumPay?.message}
            >
              {(props) => (
                <Input
                  {...register("minimumPay")}
                  {...props}
                  inputMode="numeric"
                  autoComplete="off"
                />
              )}
            </FormField>
            <FormField id="payPeriod" label="Per">
              {(props) => (
                <NativeSelect {...register("payPeriod")} {...props}>
                  <NativeSelectOption value="year">year</NativeSelectOption>
                  <NativeSelectOption value="day">day</NativeSelectOption>
                </NativeSelect>
              )}
            </FormField>
          </div>
          <FormField
            id="homeTown"
            label="Home town"
            description="Choose a town from our UK list."
            error={errors.homeTown?.message}
          >
            {(props) => (
              <Input
                {...register("homeTown")}
                {...props}
                list={HOME_TOWN_LIST_ID}
                autoComplete="off"
              />
            )}
          </FormField>
          <datalist id={HOME_TOWN_LIST_ID}>
            {homeTowns.map((option) => (
              <option key={option.key} value={option.label} />
            ))}
          </datalist>
          <FormField
            id="maxDistance"
            label="Max distance"
            description="From your home town. Remote jobs are never too far."
            error={errors.maxDistance?.message}
          >
            {(props) => (
              <NativeSelect {...register("maxDistance")} {...props}>
                <NativeSelectOption value={NO_DISTANCE}>
                  Any distance
                </NativeSelectOption>
                {MAX_DISTANCE_MILES_OPTIONS.map((miles) => (
                  <NativeSelectOption key={miles} value={String(miles)}>
                    {miles} miles
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>
        </div>
        <fieldset
          className="grid gap-1.5"
          aria-describedby={errors.workModes ? "workModes-error" : undefined}
        >
          <legend className="mb-1.5 font-semibold">Work modes</legend>
          <div id="workModes" className="flex flex-wrap gap-x-6">
            {WORK_MODE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex min-h-11 items-center gap-2.5"
              >
                <Checkbox {...register("workModes")} value={option.value} />
                {option.label}
              </label>
            ))}
          </div>
          {errors.workModes?.message ? (
            <p id="workModes-error" className="text-sm text-error">
              {errors.workModes.message}
            </p>
          ) : null}
        </fieldset>
      </div>
    </PageCardSection>
  );
}

function OtherSkillsSection() {
  const { control } = useProfileFormContext();
  return (
    <PageCardSection heading="Other skills">
      <Controller
        name="extraSkills"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            id={field.name}
            label="Other skills"
            description="Certifications, courses or tools not tied to a role or project."
            error={fieldState.error?.message}
          >
            {(props) => (
              <TokenInput {...field} {...props} item="skill" preserveCase />
            )}
          </FormField>
        )}
      />
    </PageCardSection>
  );
}

export default function ProfileForm({
  initial,
  onReload,
  cvImportEnabled = false,
}: {
  initial: StoredProfile | null;
  onReload: () => void;
  cvImportEnabled?: boolean;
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
  const [savedMessage, setSavedMessage] = useState("");
  const isSaving = useRef(false);
  const homeTowns = useHomeTownOptions();
  const form = useForm<ProfileValues>({
    defaultValues: toFormValues(initial),
  });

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
  }

  function fillFromCv(suggestion: CvSuggestion) {
    setSavedMessage("");
    form.reset(applyCvSuggestion(form.getValues(), suggestion), {
      keepDefaultValues: true,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving.current) return;
    isSaving.current = true;
    setIsBusy(true);
    setAlertMessage("");
    setSavedMessage("");
    setHasConflict(false);
    setProblems([]);
    form.clearErrors();

    const outcome = await saveProfile(
      toProfileRequest(form.getValues(), {
        summary,
        expectedVersion: version,
        lookupHomeTown: lookupIn([...savedHomeTown, ...homeTowns]),
      }),
    );
    if (outcome.kind === "saved") {
      setVersion(outcome.profile.version);
      setSavedHomeTown(savedHomeTownOption(outcome.profile));
      form.reset(toFormValues(outcome.profile));
      setSavedMessage(SAVED_MESSAGE);
    } else if (outcome.kind === "conflict") {
      setHasConflict(true);
      setAlertMessage(CONFLICT_MESSAGE);
    } else if (outcome.kind === "rejected") {
      showProblems(outcome.details);
    } else {
      setAlertMessage(SAVE_FAILED_MESSAGE);
    }
    isSaving.current = false;
    setIsBusy(false);
  }

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={save} className="grid gap-4">
        <ErrorSummary
          purpose="to save your profile"
          attempt={attempt}
          problems={problems.map((problem) => ({
            id: problem.name,
            label: problem.label,
            message: problem.message,
          }))}
        />
        {alertMessage && (
          <Banner
            tone="error"
            role="alert"
            actions={
              hasConflict ? (
                <Button type="button" size="sm" onClick={onReload}>
                  Reload
                </Button>
              ) : null
            }
          >
            <p>{alertMessage}</p>
          </Banner>
        )}
        <PageCard>
          {cvImportEnabled ? <CvUploadRow onSuggestion={fillFromCv} /> : null}
          <LookingForSection homeTowns={homeTowns} />
          <ExperienceList />
          <ProjectList />
          <OtherSkillsSection />
          <div className="mt-9 grid justify-items-end gap-2">
            <div className="w-full sm:w-auto">
              <SubmitButton
                label={SAVE_LABEL}
                busyLabel={SAVE_LABEL}
                isBusy={isBusy}
              />
            </div>
            <p role="status" className="text-sm text-muted">
              {savedMessage}
            </p>
          </div>
        </PageCard>
      </form>
    </FormProvider>
  );
}
