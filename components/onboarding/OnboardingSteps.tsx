"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import FormField from "@/components/FormField";
import { useFocusOnChange } from "@/components/auth/useFocusOnChange";
import RoleRows from "@/components/search/RoleRows";
import SearchSelect from "@/components/search/SearchSelect";
import { errorMessages } from "@/components/search/search-form-values";
import { CvImport, type CvImportOptions } from "@/components/cv/CvImport";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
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
  type StepErrorKey,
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
  type SearchRoleErrorKey,
  type SearchValues,
} from "@/lib/search/search-query";

type OnboardingFormValues = Omit<SearchValues, "skills"> & {
  skills: TokenValue;
};

const PROGRESS_NOT_KEPT_MESSAGE =
  "Your progress will not be kept because this browser is not saving it.";

function toFormValues({
  skills,
  ...values
}: SearchValues): OnboardingFormValues {
  return { ...values, skills: { tokens: skills, draft: "" } };
}

function toSearchValues({
  skills,
  ...values
}: OnboardingFormValues): SearchValues {
  return { ...values, skills: tokensWithDraft(skills) };
}

function stepErrorNames(
  step: OnboardingStepNumber,
  values: SearchValues,
): StepErrorKey[] {
  return ONBOARDING_STEPS[step - 1].fields.flatMap((field) => {
    if (field !== "roles") return [field];
    const rows = values.roles.flatMap((_, index): SearchRoleErrorKey[] => [
      `roles.${index}.title`,
      `roles.${index}.years`,
    ]);
    return ["roles", ...rows];
  });
}

function stepNumbered(number: number) {
  return ONBOARDING_STEPS.find((step) => step.number === number);
}

const HEXAGON =
  "[clip-path:polygon(25%_5%,75%_5%,100%_50%,75%_95%,25%_95%,0_50%)]";

function stepState(number: number, current: OnboardingStepNumber) {
  if (number < current) return "done";
  if (number === current) return "current";
  return "upcoming";
}

const STEP_STATE_TEXT = {
  done: " (done)",
  current: " (current step)",
  upcoming: "",
} as const;

function StepIndicator({ current }: { current: OnboardingStepNumber }) {
  return (
    <ol aria-label="Progress" className="flex justify-center pt-6 pb-2">
      {ONBOARDING_STEPS.map(({ number, label }) => {
        const state = stepState(number, current);
        return (
          <li
            key={number}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "relative flex max-w-55 min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-[0.8125rem] sm:text-[0.9375rem]",
              "not-last:after:absolute not-last:after:top-5.25 not-last:after:right-[calc(-50%+1.625rem)] not-last:after:left-[calc(50%+1.625rem)] not-last:after:h-0.5",
              state === "done"
                ? "not-last:after:bg-primary-border"
                : "not-last:after:bg-divider",
              state === "current" && "font-extrabold",
            )}
          >
            <span
              className={cn(
                "inline-flex size-11 items-center justify-center font-extrabold",
                HEXAGON,
                state === "done" && "bg-sage text-sage-ink",
                state === "current" && "bg-primary",
                state === "upcoming" && "bg-primary-wash",
              )}
            >
              {state === "done" ? (
                <Check aria-hidden="true" className="size-5" />
              ) : (
                number
              )}
            </span>
            {label}
            <span className="sr-only">{STEP_STATE_TEXT[state]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function OnboardingForm({
  storedDraft,
  storageAvailable,
  intro,
  cvImport,
}: {
  storedDraft: OnboardingDraft | null;
  storageAvailable: boolean;
  intro: ReactNode;
  cvImport?: CvImportOptions;
}) {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStepNumber>(
    storedDraft?.step ?? 1,
  );
  const [progressKept, setProgressKept] = useState(storageAvailable);
  const headingRef = useFocusOnChange(String(step));
  const form = useForm<OnboardingFormValues>({
    defaultValues: toFormValues(storedDraft?.values ?? defaultSearchValues),
  });
  const {
    control,
    register,
    getValues,
    setValue,
    setError,
    setFocus,
    clearErrors,
    formState: { errors },
  } = form;
  const salaryEntered = useWatch({ control, name: "minSalary" }).trim() !== "";
  const messages = errorMessages(errors).join(" ");
  const { label, title } = ONBOARDING_STEPS[step - 1];

  function checkAnswers(): SearchValues | null {
    const values = toSearchValues(getValues());
    const invalid = findInvalidStep(step, values);
    if (!invalid) {
      clearErrors();
      setValue("skills", { tokens: values.skills, draft: "" });
      return values;
    }

    clearErrors();
    let firstInvalidField: StepErrorKey | null = null;
    for (const name of stepErrorNames(invalid.step, values)) {
      const message = invalid.errors[name];
      if (!message) continue;
      setError(name, { type: "validation", message });
      firstInvalidField ??= name === "roles" ? "roles.0.title" : name;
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
    <>
      <StepIndicator current={step} />
      <p className="sr-only">{`Step ${step} of ${ONBOARDING_STEPS.length}: ${label}`}</p>
      <div className="grid gap-9 py-5 lg:grid-cols-[1fr_1.25fr]">
        <div>{intro}</div>
        <FormProvider {...form}>
          <div className="grid content-start gap-5">
            {step === 1 && cvImport && <CvImport {...cvImport} />}
            <form
              className="grid content-start gap-5"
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

              <h2
                ref={headingRef}
                tabIndex={-1}
                className="text-section leading-tight font-extrabold tracking-[-0.02em] outline-none"
              >
                {title}
              </h2>

              {step === 1 && (
                <>
                  <RoleRows />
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

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap gap-2">
                  {step === LAST_ONBOARDING_STEP ? (
                    <>
                      <Button type="button" onClick={createAccount}>
                        Create an account to keep this
                      </Button>
                      <Button type="submit" variant="secondary">
                        See jobs
                      </Button>
                    </>
                  ) : (
                    <Button type="submit">Continue</Button>
                  )}
                </div>
                {step > 1 && (
                  <Button type="button" variant="quiet" onClick={goBack}>
                    Back
                  </Button>
                )}
              </div>
            </form>
          </div>
        </FormProvider>
      </div>
    </>
  );
}

export default function OnboardingSteps({
  intro = null,
  cvImport,
}: {
  intro?: ReactNode;
  cvImport?: CvImportOptions;
}) {
  const isBrowser = useIsBrowser();
  if (!isBrowser) return <p role="status">Loading the steps…</p>;

  const { status, draft } = readOnboardingDraft();
  return (
    <OnboardingForm
      storedDraft={draft}
      storageAvailable={status === "ready"}
      intro={intro}
      cvImport={cvImport}
    />
  );
}
