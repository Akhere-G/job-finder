import * as z from "zod";
import { UK_LOCATION_KEYS } from "@/lib/domain/uk-locations";

const MAX_ROLES = 5;
const MAX_ROLE_LENGTH = 60;
const MAX_SKILLS = 15;
const MAX_SKILL_LENGTH = 40;
const MAX_YEARS_EXPERIENCE = 50;
const MIN_LIMIT = 10;
const MAX_LIMIT = 20;

const requiredText = (maxLength: number) =>
  z.string().trim().min(1).max(maxLength);

export const searchCriteriaSchema = z
  .strictObject({
    roles: z.array(requiredText(MAX_ROLE_LENGTH)).min(1).max(MAX_ROLES),
    location: z.enum(UK_LOCATION_KEYS),
    workMode: z.enum(["remote", "hybrid", "in-office", "unspecified"]),
    yearsExperience: z
      .number()
      .int()
      .min(0)
      .max(MAX_YEARS_EXPERIENCE)
      .optional(),
    minSalary: z.number().int().positive().optional(),
    salaryPeriod: z.enum(["year", "day", "hour"]).optional(),
    salaryCurrency: z.enum(["GBP", "EUR", "USD"]).optional(),
    skills: z.array(requiredText(MAX_SKILL_LENGTH)).max(MAX_SKILLS).optional(),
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
