import {
  parseSearchValues,
  roleErrorKey,
  type SearchRoleErrorKey,
  type SearchValues,
} from "@/lib/search/search-query";

export const ONBOARDING_STEPS = [
  {
    number: 1,
    label: "Role",
    title: "What roles are you looking for?",
    fields: ["roles", "seniority"],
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

export type StepErrorKey = keyof SearchValues | SearchRoleErrorKey;

export type StepErrors = Partial<Record<StepErrorKey, string>>;

function isStepField(
  fields: readonly (keyof SearchValues)[],
  field: PropertyKey | undefined,
): field is keyof SearchValues {
  return fields.some((name) => name === field);
}

export function validateOnboardingStep(
  step: OnboardingStepNumber,
  values: SearchValues,
): StepErrors {
  const result = parseSearchValues(values);
  if (result.success) return {};

  const fields: readonly (keyof SearchValues)[] =
    ONBOARDING_STEPS[step - 1].fields;
  const messages = new Map<StepErrorKey, Set<string>>();
  for (const issue of result.error.issues) {
    const [field] = issue.path;
    if (!isStepField(fields, field)) continue;
    const name =
      field === "roles"
        ? (roleErrorKey(values.roles, issue.path) ?? field)
        : field;
    const named = messages.get(name) ?? new Set<string>();
    named.add(issue.message);
    messages.set(name, named);
  }

  const errors: StepErrors = {};
  for (const [name, named] of messages) errors[name] = [...named].join(" ");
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
