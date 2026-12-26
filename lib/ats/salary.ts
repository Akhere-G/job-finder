import * as z from "zod";
import { salaryPeriodEnum } from "@/db/enums";
import type { NormalisedJob } from "./job-schema";

export type Salary = Pick<
  NormalisedJob,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod"
>;

export type SalaryPeriod = NonNullable<NormalisedJob["salaryPeriod"]>;

export const NO_SALARY: Salary = {
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
};

const CURRENCY_CODE = /^[A-Z]{3}$/;

const publishedSalarySchema = z
  .object({
    salaryMin: z.number().int().positive(),
    salaryMax: z.number().int().positive(),
    salaryCurrency: z.string().regex(CURRENCY_CODE),
    salaryPeriod: z.enum(salaryPeriodEnum.enumValues),
  })
  .refine((salary) => salary.salaryMin <= salary.salaryMax);

export function toPublishedSalary(candidate: unknown): Salary {
  const result = publishedSalarySchema.safeParse(candidate);
  return result.success ? result.data : NO_SALARY;
}

export function publishedSalaryRange(candidate: unknown) {
  const result = publishedSalarySchema.safeParse(candidate);
  if (!result.success) return null;

  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod } = result.data;
  return {
    min: salaryMin,
    max: salaryMax,
    currency: salaryCurrency,
    period: salaryPeriod,
  };
}
