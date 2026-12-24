import { flattenError } from "zod";
import {
  parseSearchValues,
  type SearchValues,
} from "@/lib/search/search-query";

export const ONBOARDING_STEPS = [
  {
    number: 1,
    label: "Role",
    title: "What roles are you looking for?",
    fields: ["roles", "yearsExperience", "seniority"],
  },
  {
    number: 2,
    label: "Location",
    title: "Where do you want to work?",
    fields: ["location", "workMode"],
  },
  {
    number: 3,
    label: "Salary",
    title: "Is there a minimum salary you need?",
    fields: ["minSalary", "salaryPeriod", "salaryCurrency"],
  },
  {
    number: 4,
    label: "Must-haves",
    title: "Which skills do you want to use?",
    fields: ["skills"],
  },
] as const satisfies readonly {
  number: number;
  label: string;
  title: string;
  fields: readonly (keyof SearchValues)[];
}[];

export type OnboardingStepNumber = (typeof ONBOARDING_STEPS)[number]["number"];

export const LAST_ONBOARDING_STEP: OnboardingStepNumber = 4;

export type StepErrors = Partial<Record<keyof SearchValues, string>>;

export function validateOnboardingStep(
  step: OnboardingStepNumber,
  values: SearchValues,
): StepErrors {
  const result = parseSearchValues(values);
  if (result.success) return {};

  const { fieldErrors } = flattenError(result.error);
  const errors: StepErrors = {};
  for (const field of ONBOARDING_STEPS[step - 1].fields) {
    const messages: readonly string[] = fieldErrors[field] ?? [];
    if (messages.length) errors[field] = [...new Set(messages)].join(" ");
  }
  return errors;
}

export function findInvalidStep(
  lastStep: OnboardingStepNumber,
  values: SearchValues,
): { step: OnboardingStepNumber; errors: StepErrors } | null {
  for (const { number } of ONBOARDING_STEPS) {
    if (number > lastStep) return null;
    const errors = validateOnboardingStep(number, values);
    if (Object.keys(errors).length) return { step: number, errors };
  }
  return null;
}
