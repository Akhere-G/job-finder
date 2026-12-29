"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormProvider, useForm } from "react-hook-form";
import SubmitButton from "@/components/auth/SubmitButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageCard, PageCardSection } from "@/components/ui/page-card";
import { StateBlock } from "@/components/ui/state-block";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";
import { cn } from "cn";
import { applyCvSuggestion } from "./apply-cv-suggestion";
import CvReader from "./CvReader";
import ExperienceList from "./ExperienceList";
import ProfileFormAlerts from "./ProfileFormAlerts";
import {
  LookingForSection,
  OtherSkillsSection,
  useHomeTownOptions,
} from "./ProfileSections";
import { CompanyPreferencesSection } from "./CompanyPreferencesSection";
import ProjectList from "./ProjectList";
import {
  NO_PREFERENCES,
  toFormValues,
  type ProfileValues,
} from "./profile-form-values";
import { SETUP_STEPS, firstStepWithError } from "./setup-steps";
import { useProfileSave } from "./use-profile-save";

const JOBS_PATH = "/jobs";
const FIRST_STEP = 0;
const LAST_STEP = SETUP_STEPS.length - 1;
const FILLED_MESSAGE = "We filled in what we found. Check each step.";

type Phase =
  { kind: "choose" } | { kind: "steps"; fromCv: boolean } | { kind: "saved" };

function CheckWhatWeFound() {
  return (
    <>
      <Badge tone="sage">From your CV</Badge>{" "}
      <span className="font-semibold text-foreground">
        Check what we found.
      </span>{" "}
      Fix anything that&apos;s wrong. Paid work counts most when we match jobs.
    </>
  );
}

function StepList({ current }: { current: number }) {
  return (
    <ol
      aria-label="Setup steps"
      className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      {SETUP_STEPS.map((step, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <li
            key={step.label}
            aria-current={isCurrent ? "step" : undefined}
            className="flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-8 place-items-center rounded-full border text-sm font-bold",
                isDone && "border-transparent bg-sage text-sage-ink",
                isCurrent && "border-transparent bg-primary text-foreground",
                !isDone && !isCurrent && "border-divider text-muted",
              )}
            >
              {isDone ? "✓" : index + 1}
            </span>
            <span className={cn(isCurrent ? "font-bold" : "text-muted")}>
              {step.label}
              {isDone ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ChooseHowToStart({
  cvImportEnabled,
  onSuggestion,
  onStartForm,
}: {
  cvImportEnabled: boolean;
  onSuggestion: (suggestion: CvSuggestion) => void;
  onStartForm: () => void;
}) {
  return (
    <PageCard
      className={cn(
        "grid gap-9",
        cvImportEnabled && "md:grid-cols-2 md:gap-12",
      )}
    >
      {cvImportEnabled ? (
        <PageCardSection
          heading="Upload your CV"
          lede="Fastest. We fill in your roles, experience and projects for you to check."
        >
          <CvReader
            onSuggestion={onSuggestion}
            filledMessage={FILLED_MESSAGE}
            failureActions={
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={onStartForm}
                >
                  Fill it in myself
                </Button>
              </div>
            }
          />
        </PageCardSection>
      ) : null}
      <PageCardSection
        heading="Fill it in yourself"
        lede="Add your target roles, pay, where you live and your work history. About 3 minutes."
      >
        <ol className="mb-5 grid list-decimal gap-1.5 pl-5">
          <li>What you&apos;re looking for</li>
          <li>Experience</li>
          <li>Projects (optional)</li>
        </ol>
        <Button type="button" variant="secondary" onClick={onStartForm}>
          Start the form
        </Button>
      </PageCardSection>
    </PageCard>
  );
}

function SavedProfile() {
  return (
    <PageCard>
      <StateBlock
        mood="happy"
        role="status"
        title="Your profile is saved"
        actions={
          <Button asChild>
            <Link href={JOBS_PATH}>See today&apos;s jobs</Link>
          </Button>
        }
      >
        We&apos;re finding today&apos;s jobs for you now. You can change your
        profile at any time.
      </StateBlock>
    </PageCard>
  );
}

export default function ProfileSetup({
  cvImportEnabled = false,
}: {
  cvImportEnabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  const [step, setStep] = useState(FIRST_STEP);
  const stepRef = useRef<HTMLDivElement>(null);
  const homeTowns = useHomeTownOptions();
  const form = useForm<ProfileValues>({ defaultValues: toFormValues(null) });
  const saving = useProfileSave({
    form,
    initial: null,
    homeTowns,
    completeOnboarding: true,
  });

  useEffect(() => {
    stepRef.current?.focus();
  }, [phase.kind, step]);

  function startSteps(fromCv: boolean) {
    setStep(FIRST_STEP);
    setPhase({ kind: "steps", fromCv });
  }

  function fillFromCv(suggestion: CvSuggestion) {
    form.reset(applyCvSuggestion(form.getValues(), suggestion));
    startSteps(true);
  }

  function goBack() {
    if (step === FIRST_STEP) setPhase({ kind: "choose" });
    else setStep(step - 1);
  }

  async function saveProfile() {
    const { result, problems } = await saving.save();
    if (result === "saved") {
      setPhase({ kind: "saved" });
      return;
    }
    const rejectedStep = firstStepWithError(
      problems.map((problem) => problem.name),
    );
    if (rejectedStep !== null) setStep(rejectedStep);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < LAST_STEP) {
      setStep(step + 1);
      return;
    }
    await saveProfile();
  }

  async function skipPreferences() {
    form.reset(
      { ...form.getValues(), ...NO_PREFERENCES },
      { keepDefaultValues: true },
    );
    await saveProfile();
  }

  if (phase.kind === "choose") {
    return (
      <ChooseHowToStart
        cvImportEnabled={cvImportEnabled}
        onSuggestion={fillFromCv}
        onStartForm={() => startSteps(false)}
      />
    );
  }

  if (phase.kind === "saved") return <SavedProfile />;

  const found = phase.fromCv ? <CheckWhatWeFound /> : undefined;
  const current = SETUP_STEPS[step] ?? SETUP_STEPS[FIRST_STEP];

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="grid gap-4">
        <ProfileFormAlerts
          {...saving}
          onReload={() => window.location.reload()}
        />
        <PageCard>
          <StepList current={step} />
          <div
            ref={stepRef}
            tabIndex={-1}
            role="group"
            aria-label={`Step ${step + 1} of ${SETUP_STEPS.length}: ${current.label}`}
            className="outline-none"
          >
            {step === 0 ? <LookingForSection homeTowns={homeTowns} /> : null}
            {step === 1 ? <ExperienceList lede={found} /> : null}
            {step === 2 ? (
              <>
                <ProjectList lede={found} />
                <OtherSkillsSection />
              </>
            ) : null}
            {step === 3 ? <CompanyPreferencesSection /> : null}
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="quiet" onClick={goBack}>
              Back
            </Button>
            <div className="w-full sm:w-auto">
              {step < LAST_STEP ? (
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => setStep(step + 1)}
                >
                  {current.nextLabel}
                </Button>
              ) : (
                <div className="flex flex-col-reverse gap-3 sm:flex-row">
                  <Button
                    type="button"
                    variant="quiet"
                    disabled={saving.isBusy}
                    onClick={() => void skipPreferences()}
                  >
                    Skip and save
                  </Button>
                  <SubmitButton
                    label={current.nextLabel}
                    busyLabel={current.nextLabel}
                    isBusy={saving.isBusy}
                  />
                </div>
              )}
            </div>
          </div>
        </PageCard>
      </form>
    </FormProvider>
  );
}
