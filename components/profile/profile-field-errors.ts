import type { FieldPath } from "react-hook-form";
import type { FieldDetail } from "@/lib/api/respond";
import type { ProfileValues } from "./profile-form-values";

export type FormFieldError = {
  name: FieldPath<ProfileValues>;
  label: string;
  message: string;
};

type Target = Omit<FormFieldError, "message">;

const TOP_LEVEL_FIELDS: Readonly<Record<string, Target>> = {
  targetRoles: { name: "targetRoles", label: "Target roles" },
  minimumPay: { name: "minimumPay", label: "Minimum pay" },
  homeTownKey: { name: "homeTown", label: "Home town" },
  maxDistanceMiles: { name: "maxDistance", label: "Max distance" },
  willingToRelocate: {
    name: "willingToRelocate",
    label: "Willing to relocate",
  },
  workModes: { name: "workModes", label: "Work modes" },
  extraSkills: { name: "extraSkills", label: "Other skills" },
  desiredSectors: { name: "desiredSectors", label: "Sectors you'd like" },
  unwantedSectors: { name: "unwantedSectors", label: "Sectors to avoid" },
  companyValues: { name: "companyValues", label: "What matters to you" },
  companySizes: { name: "companySizes", label: "Company size" },
  needsVisaSponsorship: {
    name: "needsVisaSponsorship",
    label: "Visa sponsorship",
  },
  employmentTypes: { name: "employmentTypes", label: "Employment type" },
};

const EXPERIENCE_FIELDS = {
  title: "job title",
  company: "company",
  description: "description",
  startMonth: "start",
  endMonth: "end",
  skills: "skills",
} as const;

const PROJECT_FIELDS = {
  name: "name",
  description: "description",
  skills: "skills",
} as const;

const INDEX_PATTERN = /^\d+$/;

function isKeyOf<Fields extends object>(
  fields: Fields,
  key: string,
): key is Extract<keyof Fields, string> {
  return Object.hasOwn(fields, key);
}

function entryTarget(
  list: string,
  index: string,
  field: string,
): Target | null {
  if (!INDEX_PATTERN.test(index)) return null;
  const position = Number(index);
  if (list === "experiences" && isKeyOf(EXPERIENCE_FIELDS, field)) {
    return {
      name: `experiences.${position}.${field}`,
      label: `Role ${position + 1}: ${EXPERIENCE_FIELDS[field]}`,
    };
  }
  if (list === "projects" && isKeyOf(PROJECT_FIELDS, field)) {
    return {
      name: `projects.${position}.${field}`,
      label: `Project ${position + 1}: ${PROJECT_FIELDS[field]}`,
    };
  }
  return null;
}

function targetFor(field: string): Target | null {
  const [first, second, third] = field.split(".");
  if (isKeyOf(TOP_LEVEL_FIELDS, first)) return TOP_LEVEL_FIELDS[first];
  if (second === undefined || third === undefined) return null;
  return entryTarget(first, second, third);
}

export function toFormFieldErrors(details: FieldDetail[]): FormFieldError[] {
  const mapped: FormFieldError[] = [];
  const seen = new Set<string>();
  for (const { field, message } of details) {
    const target = targetFor(field);
    if (!target || seen.has(target.name)) continue;
    seen.add(target.name);
    mapped.push({ ...target, message });
  }
  return mapped;
}
