import {
  COMPANY_VALUE_KEYS,
  type CompanyValueKey,
} from "@/lib/domain/company-value-preferences";
import {
  KNOWN_SIZE_BANDS,
  type CompanySizeBand,
  type EmployerSector,
  type KnownSizeBand,
} from "@/lib/domain/employer-profile";
import {
  KNOWN_EMPLOYMENT_TYPES,
  type EmploymentType,
  type KnownEmploymentType,
} from "@/lib/domain/employment-type";

export type StoredMatchPreferences = {
  desiredSectors: readonly EmployerSector[];
  unwantedSectors: readonly EmployerSector[];
  companyValues: readonly string[];
  companySizes: readonly CompanySizeBand[];
  needsVisaSponsorship: boolean;
  employmentTypes: readonly EmploymentType[];
};

function keep<Value extends string>(
  allowed: readonly Value[],
  values: readonly string[],
): Value[] {
  const kept: Value[] = [];
  for (const value of values) {
    const known = allowed.find((option) => option === value);
    if (known) kept.push(known);
  }
  return kept;
}

export type MatchPreferenceValues = {
  desiredSectors: EmployerSector[];
  unwantedSectors: EmployerSector[];
  companyValues: CompanyValueKey[];
  companySizes: KnownSizeBand[];
  needsVisaSponsorship: boolean;
  employmentTypes: KnownEmploymentType[];
};

export function toMatchPreferences(
  stored: StoredMatchPreferences,
): MatchPreferenceValues {
  return {
    desiredSectors: [...stored.desiredSectors],
    unwantedSectors: [...stored.unwantedSectors],
    companyValues: keep<CompanyValueKey>(
      COMPANY_VALUE_KEYS,
      stored.companyValues,
    ),
    companySizes: keep<KnownSizeBand>(KNOWN_SIZE_BANDS, stored.companySizes),
    needsVisaSponsorship: stored.needsVisaSponsorship,
    employmentTypes: keep<KnownEmploymentType>(
      KNOWN_EMPLOYMENT_TYPES,
      stored.employmentTypes,
    ),
  };
}
