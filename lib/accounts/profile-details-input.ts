import * as z from "zod";
import { COMPANY_VALUE_KEYS } from "@/lib/domain/company-value-preferences";
import { findGazetteerPlace } from "@/lib/domain/distance";
import {
  EMPLOYER_SECTORS,
  KNOWN_SIZE_BANDS,
} from "@/lib/domain/employer-profile";
import { KNOWN_EMPLOYMENT_TYPES } from "@/lib/domain/employment-type";
import {
  MAX_DISTANCE_MILES_OPTIONS,
  MAX_EXPERIENCE_COMPANY_LENGTH,
  MAX_EXPERIENCE_DESCRIPTION_LENGTH,
  MAX_EXPERIENCE_SKILLS,
  MAX_EXPERIENCE_TITLE_LENGTH,
  MAX_MINIMUM_PAY,
  MAX_PROFILE_EXPERIENCES,
  MAX_PROFILE_COMPANY_VALUES,
  MAX_PROFILE_EXTRA_SKILLS,
  MAX_PROFILE_PROJECTS,
  MAX_PROFILE_SECTORS,
  MAX_PROJECT_DESCRIPTION_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_SKILLS,
  MAX_TARGET_ROLES,
  PROFILE_PAY_PERIODS,
} from "@/lib/domain/profile-limits";
import { MAX_ROLE_LENGTH } from "@/lib/search/criteria";
import {
  dedupeIgnoringCase,
  hasNoNulCharacter,
  nulError,
  profileSkillSchema,
  profileSummarySchema,
} from "./profile-input";

export const PROFILE_WORK_MODE_VALUES = [
  "remote",
  "hybrid",
  "in-office",
] as const;

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_ERROR = "Enter a month and year.";
const END_BEFORE_START_ERROR = "The end month must be after the start month.";
const PAY_ERROR = `Enter a whole number from 1 to ${MAX_MINIMUM_PAY.toLocaleString("en-GB")}.`;

function text(label: string, maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength, `${label} must be ${maxLength} characters or fewer.`)
    .refine(hasNoNulCharacter, nulError);
}

function requiredText(label: string, maxLength: number) {
  return text(label, maxLength).refine(
    (value) => value.length > 0,
    `Enter ${label.toLowerCase()}.`,
  );
}

function skillList(maxSkills: number) {
  return z
    .array(profileSkillSchema)
    .max(maxSkills, `Enter up to ${maxSkills} skills.`)
    .transform(dedupeIgnoringCase);
}

function uniqueValues<Value>(values: Value[]): Value[] {
  return [...new Set(values)];
}

const month = z.string().regex(MONTH_PATTERN, MONTH_ERROR);

const experienceSchema = z
  .strictObject({
    title: requiredText("A job title", MAX_EXPERIENCE_TITLE_LENGTH),
    company: text("Company", MAX_EXPERIENCE_COMPANY_LENGTH)
      .nullable()
      .default(null)
      .transform((value) => value || null),
    description: text("Description", MAX_EXPERIENCE_DESCRIPTION_LENGTH).default(
      "",
    ),
    startMonth: month,
    endMonth: month.nullable(),
    skills: skillList(MAX_EXPERIENCE_SKILLS),
  })
  .superRefine((experience, context) => {
    if (
      experience.endMonth !== null &&
      experience.endMonth < experience.startMonth
    ) {
      context.addIssue({
        code: "custom",
        path: ["endMonth"],
        message: END_BEFORE_START_ERROR,
      });
    }
  });

const projectSchema = z.strictObject({
  name: requiredText("A project name", MAX_PROJECT_NAME_LENGTH),
  description: text("Description", MAX_PROJECT_DESCRIPTION_LENGTH).default(""),
  skills: skillList(MAX_PROJECT_SKILLS),
});

const minimumPaySchema = z.strictObject({
  amount: z
    .number({ error: PAY_ERROR })
    .int(PAY_ERROR)
    .min(1, PAY_ERROR)
    .max(MAX_MINIMUM_PAY, PAY_ERROR),
  period: z.enum(PROFILE_PAY_PERIODS),
});

function choiceList<const Values extends readonly [string, ...string[]]>(
  values: Values,
  maxItems: number,
  label: string,
) {
  return z
    .array(z.enum(values, { error: "Choose an option from the list." }))
    .max(maxItems, `Choose up to ${maxItems} ${label}.`)
    .transform(uniqueValues)
    .default([]);
}

const SECTORS_OVERLAP_ERROR =
  "A sector can't be one you'd like and one you avoid.";

const distanceSchema = z.union(
  MAX_DISTANCE_MILES_OPTIONS.map((miles) => z.literal(miles)),
  { error: "Choose a distance from the list." },
);

export const profileDetailsShape = z.strictObject({
  summary: profileSummarySchema.nullable().default(null),
  targetRoles: z
    .array(requiredText("A role", MAX_ROLE_LENGTH))
    .min(1, "Add at least one target role.")
    .max(MAX_TARGET_ROLES, `Add up to ${MAX_TARGET_ROLES} target roles.`)
    .transform(dedupeIgnoringCase),
  minimumPay: minimumPaySchema.nullable(),
  homeTownKey: z
    .string()
    .refine(
      (key) => findGazetteerPlace(key) !== null,
      "Choose a town from the list.",
    )
    .nullable(),
  maxDistanceMiles: distanceSchema.nullable(),
  willingToRelocate: z.boolean().default(false),
  workModes: z.array(z.enum(PROFILE_WORK_MODE_VALUES)).transform(uniqueValues),
  experiences: z
    .array(experienceSchema)
    .max(
      MAX_PROFILE_EXPERIENCES,
      `Add up to ${MAX_PROFILE_EXPERIENCES} roles.`,
    ),
  projects: z
    .array(projectSchema)
    .max(MAX_PROFILE_PROJECTS, `Add up to ${MAX_PROFILE_PROJECTS} projects.`),
  extraSkills: skillList(MAX_PROFILE_EXTRA_SKILLS),
  desiredSectors: choiceList(EMPLOYER_SECTORS, MAX_PROFILE_SECTORS, "sectors"),
  unwantedSectors: choiceList(EMPLOYER_SECTORS, MAX_PROFILE_SECTORS, "sectors"),
  companyValues: choiceList(
    COMPANY_VALUE_KEYS,
    MAX_PROFILE_COMPANY_VALUES,
    "values",
  ),
  companySizes: choiceList(KNOWN_SIZE_BANDS, KNOWN_SIZE_BANDS.length, "sizes"),
  needsVisaSponsorship: z.boolean().default(false),
  employmentTypes: choiceList(
    KNOWN_EMPLOYMENT_TYPES,
    KNOWN_EMPLOYMENT_TYPES.length,
    "types",
  ),
});

function sectorsOverlap(details: {
  desiredSectors: readonly string[];
  unwantedSectors: readonly string[];
}): boolean {
  for (const sector of details.unwantedSectors) {
    if (details.desiredSectors.includes(sector)) return true;
  }
  return false;
}

export function refineDisjointSectors(
  details: { desiredSectors: string[]; unwantedSectors: string[] },
  context: z.RefinementCtx,
): void {
  if (!sectorsOverlap(details)) return;
  context.addIssue({
    code: "custom",
    path: ["unwantedSectors"],
    message: SECTORS_OVERLAP_ERROR,
  });
}

export const profileDetailsSchema = profileDetailsShape.superRefine(
  refineDisjointSectors,
);

export type ProfileDetails = z.output<typeof profileDetailsSchema>;
export type ProfileExperienceInput = ProfileDetails["experiences"][number];
export type ProfileProjectInput = ProfileDetails["projects"][number];
