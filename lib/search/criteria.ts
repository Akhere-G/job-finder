import * as z from "zod";
import { UK_LOCATION_KEYS } from "@/lib/domain/uk-locations";

export const MAX_ROLES = 5;
export const MAX_ROLE_LENGTH = 60;
export const MAX_SKILLS = 15;
export const MAX_SKILL_LENGTH = 40;
export const MAX_YEARS_EXPERIENCE = 50;
const MIN_LIMIT = 10;
export const MAX_LIMIT = 20;
export const SEARCH_SENIORITIES = [
  "intern",
  "junior",
  "mid",
  "senior",
  "lead",
] as const;

const requiredText = (field: string, maxLength: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter a ${field}.`)
    .max(maxLength, `Each ${field} must be ${maxLength} characters or fewer.`);

const experienceError = `Enter a whole number from 0 to ${MAX_YEARS_EXPERIENCE}.`;
const salaryError = "Enter a whole number greater than 0.";

const roleSchema = z.strictObject({
  title: requiredText("role", MAX_ROLE_LENGTH),
  yearsExperience: z
    .number({ error: experienceError })
    .int(experienceError)
    .min(0, experienceError)
    .max(MAX_YEARS_EXPERIENCE, experienceError)
    .optional(),
});

export const searchCriteriaSchema = z
  .strictObject({
    roles: z
      .array(roleSchema)
      .min(1, "Enter at least one role.")
      .max(MAX_ROLES, `Enter up to ${MAX_ROLES} roles.`),
    location: z.enum(UK_LOCATION_KEYS, { error: "Choose a UK location." }),
    workMode: z.enum(["remote", "hybrid", "in-office", "unspecified"], {
      error: "Choose a work mode.",
    }),
    seniority: z
      .enum(SEARCH_SENIORITIES, { error: "Choose a level." })
      .optional(),
    minSalary: z
      .number({ error: salaryError })
      .int(salaryError)
      .positive(salaryError)
      .optional(),
    salaryPeriod: z
      .enum(["year", "day", "hour"], { error: "Choose a salary period." })
      .optional(),
    salaryCurrency: z
      .enum(["GBP", "EUR", "USD"], { error: "Choose a salary currency." })
      .optional(),
    skills: z
      .array(requiredText("skill", MAX_SKILL_LENGTH))
      .max(MAX_SKILLS, `Enter up to ${MAX_SKILLS} skills.`)
      .optional(),
    limit: z.number().int().min(MIN_LIMIT).max(MAX_LIMIT).default(MAX_LIMIT),
  })
  .superRefine((value, ctx) => {
    if (value.minSalary === undefined) return;
    if (!value.salaryPeriod) {
      ctx.addIssue({
        code: "custom",
        path: ["salaryPeriod"],
        message: "Choose a salary period",
      });
    }
    if (!value.salaryCurrency) {
      ctx.addIssue({
        code: "custom",
        path: ["salaryCurrency"],
        message: "Choose a salary currency",
      });
    }
  });

export type SearchCriteria = z.infer<typeof searchCriteriaSchema>;

export type SearchRole = SearchCriteria["roles"][number];
