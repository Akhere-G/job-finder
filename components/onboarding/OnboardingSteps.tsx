"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import FormField from "@/components/FormField";
import { useFocusOnChange } from "@/components/auth/useFocusOnChange";
import SearchSelect from "@/components/search/SearchSelect";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsBrowser } from "@/components/onboarding/useIsBrowser";
import {
  readOnboardingDraft,
  saveOnboardingDraft,
  type OnboardingDraft,
} from "@/lib/accounts/onboarding-draft";
import {
  findInvalidStep,
  LAST_ONBOARDING_STEP,
  ONBOARDING_STEPS,
  type OnboardingStepNumber,
} from "@/lib/accounts/onboarding-steps";
import { ONBOARDING_COMPLETE_PATH } from "@/lib/domain/auth-redirect";
import {
  locationLabels,
  salaryCurrencyLabels,
  salaryPeriodLabels,
  tokensWithDraft,
  seniorityOptions,
  workModeLabels,
} from "@/lib/search/search-field-options";
import {
  defaultSearchValues,
  parseSearchValues,
  searchHref,
  type SearchValues,
} from "@/lib/search/search-query";

type OnboardingFormValues = Omit<SearchValues, "roles" | "skills"> & {
  roles: TokenValue;
  skills: TokenValue;
};

const PROGRESS_NOT_KEPT_MESSAGE =
  "Your progress will not be kept because this browser is not saving it.";

function toFormValues({
  roles,
  skills,
  ...values
}: SearchValues): OnboardingFormValues {
  return {
    ...values,
    roles: { tokens: roles, draft: "" },
    skills: { tokens: skills, draft: "" },
  };
}

function toSearchValues({
  roles,
  skills,
  ...values
}: OnboardingFormValues): SearchValues {
  return {
    ...values,
    roles: tokensWithDraft(roles),
    skills: tokensWithDraft(skills),
  };
}

function stepNumbered(number: number) {
  return ONBOARDING_STEPS.find((step) => step.number === number);
}

function StepIndicator({ current }: { current: OnboardingStepNumber }) {
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Onboarding steps">
      {ONBOARDING_STEPS.map(({ number, label }) => (
        <li
          key={number}
          aria-current={number === current ? "step" : undefined}
          className={`min-w-0 border-t-4 pt-2 text-xs [overflow-wrap:anywhere] sm:text-sm ${
            number === current
              ? "border-foreground font-semibold"
              : "border-divider text-muted"
          }`}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}

function OnboardingForm({
  storedDraft,
  storageAvailable,
}: {
  storedDraft: OnboardingDraft | null;
  storageAvailable: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStepNumber>(
    storedDraft?.step ?? 1,
  );
  const [progressKept, setProgressKept] = useState(storageAvailable);
  const headingRef = useFocusOnChange(String(step));
  const {
    control,
    register,
    getValues,
    setValue,
    setError,
    setFocus,
    clearErrors,
    formState: { errors },
  } = useForm<OnboardingFormValues>({
    defaultValues: toFormValues(storedDraft?.values ?? defaultSearchValues),
  });
  const salaryEntered = useWatch({ control, name: "minSalary" }).trim() !== "";
  const messages = [
    ...new Set(Object.values(errors).map((error) => error.message)),
  ]
    .filter(Boolean)
    .join(" ");
  const { label, title } = ONBOARDING_STEPS[step - 1];

  function checkAnswers(): SearchValues | null {
    const values = toSearchValues(getValues());
    const invalid = findInvalidStep(step, values);
    if (!invalid) {
      clearErrors();
      setValue("roles", { tokens: values.roles, draft: "" });
      setValue("skills", { tokens: values.skills, draft: "" });
      return values;
    }

    clearErrors();
    let firstInvalidField: keyof SearchValues | null = null;
    for (const field of ONBOARDING_STEPS[invalid.step - 1].fields) {
      const message = invalid.errors[field];
      if (!message) continue;
      setError(field, { type: "validation", message });
      firstInvalidField ??= field;
    }
    if (invalid.step !== step) setStep(invalid.step);
    else if (firstInvalidField) setFocus(firstInvalidField);
    return null;
  }

  function keepProgress(nextStep: OnboardingStepNumber, values: SearchValues) {
    const saved = saveOnboardingDraft({ step: nextStep, values });
    if (!saved) setProgressKept(false);
    return saved;
  }

  function continueToNextStep() {
    const values = checkAnswers();
    const next = stepNumbered(step + 1);
    if (!values || !next) return;
    keepProgress(next.number, values);
    setStep(next.number);
  }

  function goBack() {
    const previous = stepNumbered(step - 1);
    if (previous) setStep(previous.number);
  }

  function showJobs() {
    const values = checkAnswers();
    if (!values) return;
    const result = parseSearchValues(values);
    if (result.success) router.push(searchHref("/jobs", result.data));
  }

  function createAccount() {
    const values = checkAnswers();
    if (!values || !keepProgress(step, values)) return;
    router.push(`/sign-up?next=${ONBOARDING_COMPLETE_PATH}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === LAST_ONBOARDING_STEP) showJobs();
    else continueToNextStep();
  }

  return (
    <form
      className="grid gap-5 rounded-2xl border border-divider bg-surface p-4 sm:p-8"
      noValidate
      onSubmit={submit}
      onChange={() => clearErrors()}
    >
      <div role="alert" className="sr-only">
        {messages}
      </div>
      <p role="status" className="text-sm leading-6">
        {progressKept ? "" : PROGRESS_NOT_KEPT_MESSAGE}
      </p>

      <StepIndicator current={step} />
      <div className="grid gap-1">
        <p className="text-sm text-muted">{`Step ${step} of ${ONBOARDING_STEPS.length}: ${label}`}</p>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl leading-tight font-bold tracking-tight outline-none"
        >
          {title}
        </h2>
      </div>

      {step === 1 && (
        <>
          <Controller
            name="roles"
            control={control}
            render={({ field, fieldState }) => (
              <FormField
                id={field.name}
                label="Roles"
                description="Enter a job title, then press Enter or choose Add role. Add up to five roles."
                error={fieldState.error?.message}
              >
                {(props) => (
                  <TokenInput {...field} {...props} aria-required="true" />
                )}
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
          <SearchSelect
            registration={register("seniority")}
            label="Level (optional)"
            options={seniorityOptions}
            error={errors.seniority?.message}
            required={false}
          />
        </>
      )}

      {step === 2 && (
        <>
          <SearchSelect
            registration={register("location")}
            label="Location"
            options={locationLabels}
            error={errors.location?.message}
          />
          <SearchSelect
            registration={register("workMode")}
            label="Work mode"
            options={workModeLabels}
            error={errors.workMode?.message}
          />
        </>
      )}

      {step === 3 && (
        <>
          <FormField
            id="minSalary"
            label="Minimum salary (optional)"
            error={errors.minSalary?.message}
          >
            {(props) => (
              <Input
                {...register("minSalary")}
                {...props}
                inputMode="numeric"
              />
            )}
          </FormField>
          {salaryEntered && (
            <div className="grid gap-3 border-s-2 border-border ps-3 sm:grid-cols-2">
              <SearchSelect
                registration={register("salaryPeriod")}
                label="Salary period"
                options={salaryPeriodLabels}
                error={errors.salaryPeriod?.message}
              />
              <SearchSelect
                registration={register("salaryCurrency")}
                label="Currency"
                options={salaryCurrencyLabels}
                error={errors.salaryCurrency?.message}
              />
            </div>
          )}
        </>
      )}

      {step === 4 && (
        <Controller
          name="skills"
          control={control}
          render={({ field, fieldState }) => (
            <FormField
              id={field.name}
              label="Skills (optional)"
              description="Enter a skill, then press Enter or choose Add skill. Add up to 15 skills."
              error={fieldState.error?.message}
            >
              {(props) => <TokenInput {...field} {...props} />}
            </FormField>
          )}
        />
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        {step > 1 && (
          <Button
            type="button"
            variant="secondary"
            className="font-semibold"
            onClick={goBack}
          >
            Back
          </Button>
        )}
        {step === LAST_ONBOARDING_STEP ? (
          <>
            <Button
              type="submit"
              className="border-(--primary-border) px-6 font-semibold"
            >
              See jobs
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="font-semibold"
              onClick={createAccount}
            >
              Create an account to keep this
            </Button>
          </>
        ) : (
          <Button
            type="submit"
            className="border-(--primary-border) px-6 font-semibold"
          >
            Continue
          </Button>
        )}
      </div>
    </form>
  );
}

export default function OnboardingSteps() {
  const isBrowser = useIsBrowser();
  if (!isBrowser) return <p role="status">Loading the steps…</p>;

  const { status, draft } = readOnboardingDraft();
  return (
    <OnboardingForm storedDraft={draft} storageAvailable={status === "ready"} />
  );
}
