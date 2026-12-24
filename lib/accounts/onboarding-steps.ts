import {
  parseSearchValues,
  type SearchValues,
} from "@/lib/search/search-query";

export const ONBOARDING_STEPS = [
  {
    number: 1,
    label: "Role",
    title: "What roles are you looking for?",
    fields: ["roles"],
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

const ROW_FIELDS: ReadonlySet<PropertyKey> = new Set(["roles"]);

export type StepErrors = Partial<Record<string, string>>;

export function validateOnboardingStep(
  step: OnboardingStepNumber,
  values: SearchValues,
): StepErrors {
  const result = parseSearchValues(values);
  if (result.success) return {};

  const fields: readonly PropertyKey[] = ONBOARDING_STEPS[step - 1].fields;
  const messages = new Map<string, Set<string>>();
  for (const issue of result.error.issues) {
    const [field] = issue.path;
    if (field === undefined || !fields.includes(field)) continue;
    const name = ROW_FIELDS.has(field) ? issue.path.join(".") : String(field);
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
