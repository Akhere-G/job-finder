import * as z from "zod";
import {
  ONBOARDING_STEPS,
  type OnboardingStepNumber,
} from "./onboarding-steps";

const version = 1;
export const ONBOARDING_DRAFT_KEY = `buzzscout:onboarding:v${version}`;

const stepNumbers = ONBOARDING_STEPS.map((step) => step.number);

const draftSchema = z.strictObject({
  version: z.literal(version),
  step: z.literal(stepNumbers),
  values: z.strictObject({
    roles: z.array(z.string()),
    location: z.string(),
    workMode: z.string(),
    yearsExperience: z.string(),
    seniority: z.string().default(""),
    minSalary: z.string(),
    salaryPeriod: z.string(),
    salaryCurrency: z.string(),
    skills: z.array(z.string()),
  }),
});

export type OnboardingDraft = {
  step: OnboardingStepNumber;
  values: z.infer<typeof draftSchema>["values"];
};

type OnboardingDraftSnapshot = {
  status: "ready" | "unavailable";
  draft: OnboardingDraft | null;
};

const noDraft: OnboardingDraftSnapshot = { status: "ready", draft: null };
const unavailable: OnboardingDraftSnapshot = {
  status: "unavailable",
  draft: null,
};

function parseDraft(value: string): OnboardingDraft | null {
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    return null;
  }

  const parsed = draftSchema.safeParse(data);
  if (!parsed.success) return null;
  return { step: parsed.data.step, values: parsed.data.values };
}

export function clearOnboardingDraft(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    return;
  }
}

export function readOnboardingDraft(): OnboardingDraftSnapshot {
  let value: string | null;
  try {
    value = window.localStorage.getItem(ONBOARDING_DRAFT_KEY);
  } catch {
    return unavailable;
  }
  if (value === null) return noDraft;

  const draft = parseDraft(value);
  if (!draft) clearOnboardingDraft();
  return { status: "ready", draft };
}

export function saveOnboardingDraft({
  step,
  values,
}: OnboardingDraft): boolean {
  try {
    window.localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version, step, values }),
    );
    return true;
  } catch {
    return false;
  }
}
