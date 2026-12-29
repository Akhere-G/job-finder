"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { PageCardSection } from "@/components/ui/page-card";
import {
  COMPANY_VALUE_KEYS,
  COMPANY_VALUE_LABELS,
} from "@/lib/domain/company-value-preferences";
import {
  EMPLOYER_SECTORS,
  KNOWN_SIZE_BANDS,
  SECTOR_LABELS,
  SIZE_BAND_LABELS,
  type EmployerSector,
  type KnownSizeBand,
} from "@/lib/domain/employer-profile";
import {
  EMPLOYMENT_TYPE_LABELS,
  KNOWN_EMPLOYMENT_TYPES,
} from "@/lib/domain/employment-type";
import {
  MAX_PROFILE_COMPANY_VALUES,
  MAX_PROFILE_SECTORS,
} from "@/lib/domain/profile-limits";
import type { ProfileValues } from "./profile-form-values";

type ListField =
  | "desiredSectors"
  | "unwantedSectors"
  | "companyValues"
  | "companySizes"
  | "employmentTypes";

type Option = { value: string; label: string };

const SIZE_NAMES = {
  startup: "Startup",
  scaleup: "Scale-up",
  midsize: "Mid-size",
  enterprise: "Enterprise",
} satisfies Record<KnownSizeBand, string>;

function sectorOptions(): Option[] {
  const options: Option[] = [];
  for (const sector of EMPLOYER_SECTORS) {
    if (sector !== "other") {
      options.push({ value: sector, label: SECTOR_LABELS[sector] });
    }
  }
  return options;
}

function valueOptions(): Option[] {
  const options: Option[] = [];
  for (const key of COMPANY_VALUE_KEYS) {
    options.push({ value: key, label: COMPANY_VALUE_LABELS[key] });
  }
  return options;
}

function sizeOptions(): Option[] {
  const options: Option[] = [];
  for (const size of KNOWN_SIZE_BANDS) {
    options.push({
      value: size,
      label: `${SIZE_NAMES[size]} (${SIZE_BAND_LABELS[size]})`,
    });
  }
  return options;
}

function employmentOptions(): Option[] {
  const options: Option[] = [];
  for (const type of KNOWN_EMPLOYMENT_TYPES) {
    options.push({ value: type, label: EMPLOYMENT_TYPE_LABELS[type] });
  }
  return options;
}

const SECTOR_OPTIONS = sectorOptions();
const VALUE_OPTIONS = valueOptions();
const SIZE_OPTIONS = sizeOptions();
const EMPLOYMENT_OPTIONS = employmentOptions();

function ChoiceGroup({
  name,
  legend,
  hint,
  options,
  chosen,
  max,
  blocked = [],
}: {
  name: ListField;
  legend: string;
  hint: string;
  options: readonly Option[];
  chosen: readonly string[];
  max?: number;
  blocked?: readonly string[];
}) {
  const {
    register,
    formState: { errors },
  } = useFormContext<ProfileValues>();
  const error = errors[name]?.message;
  const hintId = `${name}-hint`;
  const errorId = `${name}-error`;
  const full = max !== undefined && chosen.length >= max;

  return (
    <fieldset
      id={name}
      className="grid gap-1.5"
      aria-describedby={error ? `${hintId} ${errorId}` : hintId}
    >
      <legend className="mb-1 font-semibold">{legend}</legend>
      <p id={hintId} className="text-sm text-muted">
        {hint}
      </p>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {options.map((option) => {
          const isChosen = chosen.includes(option.value);
          const disabled =
            !isChosen && (blocked.includes(option.value) || full);
          return (
            <label
              key={option.value}
              className="flex min-h-11 items-center gap-2.5 has-disabled:text-muted"
            >
              <Checkbox
                {...register(name)}
                value={option.value}
                disabled={disabled}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function CompanyPreferencesSection() {
  const { control, register } = useFormContext<ProfileValues>();
  const [desired, unwanted, values, sizes, types] = useWatch({
    control,
    name: [
      "desiredSectors",
      "unwantedSectors",
      "companyValues",
      "companySizes",
      "employmentTypes",
    ],
  });
  const desiredSectors: readonly EmployerSector[] = desired ?? [];
  const unwantedSectors: readonly EmployerSector[] = unwanted ?? [];

  return (
    <PageCardSection heading="Company preferences">
      <div className="grid gap-6">
        <p className="text-muted">
          Optional. These help rank your jobs; only sectors to avoid hide jobs.
        </p>
        <ChoiceGroup
          name="desiredSectors"
          legend="Sectors you'd like"
          hint={`Choose up to ${MAX_PROFILE_SECTORS}. Jobs in these sectors rank a little higher.`}
          options={SECTOR_OPTIONS}
          chosen={desiredSectors}
          max={MAX_PROFILE_SECTORS}
          blocked={unwantedSectors}
        />
        <ChoiceGroup
          name="unwantedSectors"
          legend="Sectors to avoid"
          hint={`Choose up to ${MAX_PROFILE_SECTORS}. We hide jobs at employers in these sectors.`}
          options={SECTOR_OPTIONS}
          chosen={unwantedSectors}
          max={MAX_PROFILE_SECTORS}
          blocked={desiredSectors}
        />
        <ChoiceGroup
          name="companyValues"
          legend="What matters to you"
          hint={`Choose up to ${MAX_PROFILE_COMPANY_VALUES}. We look for them in what employers say about themselves.`}
          options={VALUE_OPTIONS}
          chosen={values ?? []}
          max={MAX_PROFILE_COMPANY_VALUES}
        />
        <ChoiceGroup
          name="companySizes"
          legend="Company size"
          hint="Choose any that suit you."
          options={SIZE_OPTIONS}
          chosen={sizes ?? []}
        />
        <ChoiceGroup
          name="employmentTypes"
          legend="Employment type"
          hint="Leave both clear if either is fine."
          options={EMPLOYMENT_OPTIONS}
          chosen={types ?? []}
        />
        <div className="grid gap-1">
          <label className="flex min-h-11 items-center gap-2.5 font-semibold">
            <Checkbox
              {...register("needsVisaSponsorship")}
              aria-describedby="needsVisaSponsorship-hint"
            />
            I need visa sponsorship to work in the UK
          </label>
          <p id="needsVisaSponsorship-hint" className="text-sm text-muted">
            We point out employers on the Home Office register of licensed
            sponsors.
          </p>
        </div>
      </div>
    </PageCardSection>
  );
}
