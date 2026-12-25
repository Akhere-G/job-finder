"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  Controller,
  FormProvider,
  useForm,
  useWatch,
  type FieldErrors,
  type Resolver,
} from "react-hook-form";
import FormField from "@/components/FormField";
import RoleRows from "@/components/search/RoleRows";
import SearchSelect from "@/components/search/SearchSelect";
import TokenInput, { type TokenValue } from "@/components/search/TokenInput";
import {
  toFormDefaults,
  validateCriteriaValues,
} from "@/components/search/search-form-values";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { MAX_YEARS_EXPERIENCE } from "@/lib/search/criteria";
import {
  locationLabels,
  tokensWithDraft,
  workModeLabels,
} from "@/lib/search/search-field-options";
import {
  defaultSearchValues,
  type SearchRoleValues,
} from "@/lib/search/search-query";
import type { CvSuggestionResult } from "./cv-requests";

const WHOLE_NUMBER = /^\d+$/;
const SKILLS_ONLY_ROLES: SearchRoleValues[] = [
  { title: "Skills only", years: "" },
];
const YEARS_ERROR = `Enter a whole number from 0 to ${MAX_YEARS_EXPERIENCE}.`;

export type ProfileChoice = { skills: string[]; yearsExperience?: number };

export type AppliedCv = {
  roles?: SearchRoleValues[];
  skills: string[];
  location?: string;
  workMode?: string;
  profile?: ProfileChoice;
};

type ReviewValues = {
  roles: SearchRoleValues[];
  skills: TokenValue;
  hintLocation: string;
  useLocation: boolean;
  hintWorkMode: string;
  useWorkMode: boolean;
  updateProfile: boolean;
  profileYears: string;
};

function largestYears(suggestion: CvSuggestionResult): string {
  const years = suggestion.roles.flatMap(({ yearsExperience }) =>
    yearsExperience === undefined ? [] : [yearsExperience],
  );
  return years.length === 0 ? "" : String(Math.max(...years));
}

function reviewDefaults(suggestion: CvSuggestionResult): ReviewValues {
  return {
    roles: suggestion.roles.map(({ title, yearsExperience }) => ({
      title,
      years: yearsExperience === undefined ? "" : String(yearsExperience),
    })),
    skills: { tokens: suggestion.skills, draft: "" },
    hintLocation: suggestion.location ?? "",
    useLocation: suggestion.location !== undefined,
    hintWorkMode: suggestion.workMode ?? "",
    useWorkMode: suggestion.workMode !== undefined,
    updateProfile: false,
    profileYears: largestYears(suggestion),
  };
}

function readProfileYears(value: string): number | undefined | null {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  if (!WHOLE_NUMBER.test(trimmed)) return null;
  const years = Number(trimmed);
  return years > MAX_YEARS_EXPERIENCE ? null : years;
}

function toApplied(values: ReviewValues, keepRoles: boolean): AppliedCv {
  const skills = tokensWithDraft(values.skills);
  const years = readProfileYears(values.profileYears) ?? undefined;
  return {
    ...(keepRoles && { roles: values.roles }),
    skills,
    ...(values.useLocation && { location: values.hintLocation }),
    ...(values.useWorkMode && { workMode: values.hintWorkMode }),
    ...(values.updateProfile && {
      profile: {
        skills,
        ...(years !== undefined && { yearsExperience: years }),
      },
    }),
  };
}

function resolverFor(keepRoles: boolean): Resolver<ReviewValues> {
  return (values) => {
    const errors: FieldErrors<ReviewValues> = {};
    const validation = validateCriteriaValues({
      ...toFormDefaults(defaultSearchValues),
      roles: keepRoles ? values.roles : SKILLS_ONLY_ROLES,
      skills: values.skills,
    });
    if (!validation.success) {
      if (keepRoles && validation.errors.roles) {
        errors.roles = validation.errors.roles;
      }
      if (validation.errors.skills) errors.skills = validation.errors.skills;
    }
    if (
      values.updateProfile &&
      readProfileYears(values.profileYears) === null
    ) {
      errors.profileYears = { type: "validation", message: YEARS_ERROR };
    }
    return Object.keys(errors).length > 0
      ? { values: {}, errors }
      : { values, errors: {} };
  };
}

type CvSuggestionReviewProps = {
  suggestion: CvSuggestionResult;
  signedIn: boolean;
  onApply: (applied: AppliedCv) => void;
  onDiscard: () => void;
};

export function CvSuggestionReview({
  suggestion,
  signedIn,
  onApply,
  onDiscard,
}: CvSuggestionReviewProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const keepRoles = suggestion.roles.length > 0;
  const form = useForm<ReviewValues>({
    defaultValues: reviewDefaults(suggestion),
    resolver: resolverFor(keepRoles),
    shouldFocusError: true,
  });
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = form;
  const updateProfile = useWatch({ control, name: "updateProfile" });

  useEffect(() => headingRef.current?.focus(), []);

  return (
    <FormProvider {...form}>
      <form
        aria-labelledby={headingId}
        className="grid gap-5 rounded-lg border border-divider bg-surface p-4"
        noValidate
        onSubmit={handleSubmit((values) =>
          onApply(toApplied(values, keepRoles)),
        )}
      >
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="text-section leading-tight font-extrabold tracking-[-0.02em] outline-none"
        >
          Check what we found
        </h2>
        <p className="text-sm text-muted">
          Change or remove anything before you apply it. Nothing is saved until
          you search or save.
          {suggestion.truncated &&
            " Your CV was long, so we read the first part only."}
        </p>

        {keepRoles ? (
          <RoleRows idPrefix="cv-roles" />
        ) : (
          <p className="text-sm">We couldn’t find job titles in your CV.</p>
        )}

        <Controller
          name="skills"
          control={control}
          render={({ field, fieldState }) => (
            <FormField
              id="cv-skills"
              label="Skills"
              description="Remove any skill you don’t want to search for."
              error={fieldState.error?.message}
            >
              {(props) => <TokenInput {...field} {...props} />}
            </FormField>
          )}
        />

        {suggestion.location !== undefined && (
          <HintField label="Use this location" name="useLocation">
            <SearchSelect
              registration={register("hintLocation")}
              label="Location"
              options={locationLabels}
            />
          </HintField>
        )}
        {suggestion.workMode !== undefined && (
          <HintField label="Use this work mode" name="useWorkMode">
            <SearchSelect
              registration={register("hintWorkMode")}
              label="Work mode"
              options={workModeLabels}
            />
          </HintField>
        )}

        {signedIn && (
          <div className="grid gap-3">
            <CheckboxRow name="updateProfile">
              Also update my Profile skills and years of experience
            </CheckboxRow>
            {updateProfile && (
              <FormField
                id="cv-profile-years"
                label="Profile years of experience"
                description="We suggest your longest time in one role."
                error={errors.profileYears?.message}
              >
                {(props) => (
                  <Input
                    {...register("profileYears")}
                    {...props}
                    inputMode="numeric"
                  />
                )}
              </FormField>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit">
            {keepRoles ? "Apply to search" : "Keep only the skills"}
          </Button>
          <Button type="button" variant="secondary" onClick={onDiscard}>
            Discard
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function CheckboxRow({
  name,
  children,
}: {
  name: "useLocation" | "useWorkMode" | "updateProfile";
  children: string;
}) {
  const id = useId();
  return (
    <Controller<ReviewValues, typeof name>
      name={name}
      render={({ field }) => (
        <div className="flex items-start gap-3">
          <Checkbox
            id={id}
            className="mt-0.5"
            checked={field.value}
            onChange={(event) => field.onChange(event.target.checked)}
            onBlur={field.onBlur}
            ref={field.ref}
          />
          <label htmlFor={id} className="min-w-0 text-sm leading-6">
            {children}
          </label>
        </div>
      )}
    />
  );
}

function HintField({
  label,
  name,
  children,
}: {
  label: string;
  name: "useLocation" | "useWorkMode";
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      {children}
      <CheckboxRow name={name}>{label}</CheckboxRow>
    </div>
  );
}
