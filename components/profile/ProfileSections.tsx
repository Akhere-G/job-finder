"use client";

import { useEffect, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import FormField from "@/components/FormField";
import TokenInput from "@/components/search/TokenInput";
import { suggestSkills } from "@/lib/domain/skill-suggestions";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { PageCardSection } from "@/components/ui/page-card";
import { MAX_DISTANCE_MILES_OPTIONS } from "@/lib/domain/profile-limits";
import { suggestRoles } from "@/lib/domain/role-suggestions";
import { loadHomeTownOptions, type HomeTownOption } from "./home-town-options";
import {
  NO_DISTANCE,
  type ProfileValues,
  type WorkModeValue,
} from "./profile-form-values";

const HOME_TOWN_LIST_ID = "home-town-options";

const WORK_MODE_OPTIONS: readonly { value: WorkModeValue; label: string }[] = [
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "in-office", label: "In office" },
];

export function useHomeTownOptions() {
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

export function lookupIn(options: readonly HomeTownOption[]) {
  const byLabel = new Map<string, string>();
  for (const option of options) {
    byLabel.set(option.label.toLowerCase(), option.key);
  }
  return (label: string) => byLabel.get(label.toLowerCase()) ?? null;
}

export function LookingForSection({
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
              error={fieldState.error?.message}
            >
              {(props) => (
                <TokenInput
                  {...field}
                  {...props}
                  item="role"
                  suggest={suggestRoles}
                />
              )}
            </FormField>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="minimumPay"
            label="Minimum pay"
            error={errors.minimumPay?.message}
          >
            {(props) => (
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-muted"
                  >
                    £
                  </span>
                  <Input
                    {...register("minimumPay")}
                    {...props}
                    className="ps-7"
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </div>
                <NativeSelect
                  {...register("payPeriod")}
                  id="payPeriod"
                  aria-label="Pay period"
                >
                  <NativeSelectOption value="year">per year</NativeSelectOption>
                  <NativeSelectOption value="day">per day</NativeSelectOption>
                </NativeSelect>
              </div>
            )}
          </FormField>
          <FormField
            id="homeTown"
            label="Home town"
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
        <div className="grid gap-1">
          <label className="flex min-h-11 items-center gap-2.5 font-semibold">
            <Checkbox
              {...register("willingToRelocate")}
              aria-describedby="willingToRelocate-hint"
            />
            I&apos;m willing to relocate
          </label>
          <p id="willingToRelocate-hint" className="text-sm text-muted">
            If not, we hide jobs beyond your max distance.
          </p>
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

export function OtherSkillsSection() {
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
              <TokenInput
                {...field}
                {...props}
                item="skill"
                preserveCase
                suggest={suggestSkills}
              />
            )}
          </FormField>
        )}
      />
    </PageCardSection>
  );
}
