import {
  locationScopeEnum,
  providerEnum,
  salaryPeriodEnum,
  seniorityEnum,
  workModeEnum,
} from "@/db/enums";
import * as z from "zod";

export const normalisedJobSchema = z
  .object({
    externalSource: z.enum(providerEnum.enumValues),
    externalId: z.string(),
    title: z.string(),
    seniority: z.enum(seniorityEnum.enumValues),
    locationText: z.string().nullable(),
    locationScope: z.enum(locationScopeEnum.enumValues),
    locationPlaces: z.array(z.string()),
    locationHints: z.array(z.string()),
    workMode: z.enum(workModeEnum.enumValues),
    salaryMin: z.number().int().nonnegative().min(1).nullable(),
    salaryMax: z.number().int().nonnegative().nullable(),
    salaryCurrency: z.string().length(3).nullable(),
    salaryPeriod: z.enum(salaryPeriodEnum.enumValues).nullable(),
    description: z.string().nullable(),
    applyUrl: z.url({ protocol: /^https$/ }),
    postedAt: z.date().nullable(),
  })
  .superRefine((value, ctx) => {
    if (
      value.salaryMin &&
      value.salaryMax &&
      value.salaryMin > value.salaryMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["salaryMax"],
        message: "Salary min should be less than salary max",
      });
    }

    if (
      (value.salaryMin !== null || value.salaryMax !== null) &&
      !value.salaryCurrency
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["salaryCurrency"],
        message: "Salary currency should be set if salary min or salary max is",
      });
    }

    if (
      (value.salaryMin !== null || value.salaryMax !== null) &&
      !value.salaryPeriod
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["salaryPeriod"],
        message: "Salary period should be set if salary min or salary max is",
      });
    }
  });

export type NormalisedJob = z.infer<typeof normalisedJobSchema>;
