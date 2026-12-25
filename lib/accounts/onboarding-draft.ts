import * as z from "zod";
import { MAX_ROLES } from "@/lib/search/criteria";
import type { SearchRoleValues } from "@/lib/search/search-query";
import {
  ONBOARDING_STEPS,
  type OnboardingStepNumber,
} from "./onboarding-steps";

const version = 2;
const legacyVersion = 1;
const draftKey = (draftVersion: number) =>
  `buzzscout:onboarding:v${draftVersion}`;
export const ONBOARDING_DRAFT_KEY = draftKey(version);
const LEGACY_DRAFT_KEY = draftKey(legacyVersion);

const stepNumbers = ONBOARDING_STEPS.map((step) => step.number);
const emptyRoleRows = (): SearchRoleValues[] => [{ title: "", years: "" }];

const sharedValues = {
  location: z.string(),
  workMode: z.string(),
  seniority: z.string().default(""),
  minSalary: z.string(),
  salaryPeriod: z.string(),
  salaryCurrency: z.string(),
  skills: z.array(z.string()),
};

const draftSchema = z.strictObject({
  version: z.literal(version),
  step: z.literal(stepNumbers),
  values: z.strictObject({
    ...sharedValues,
    roles: z
      .array(z.strictObject({ title: z.string(), years: z.string() }))
      .max(MAX_ROLES)
      .transform((roles) => (roles.length ? roles : emptyRoleRows())),
  }),
});

const legacyDraftSchema = z.strictObject({
  version: z.literal(legacyVersion),
  step: z.literal(stepNumbers),
  values: z.strictObject({
    ...sharedValues,
    roles: z.array(z.string()),
    yearsExperience: z.string(),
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

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseDraft(value: string): OnboardingDraft | null {
  const parsed = draftSchema.safeParse(parseJson(value));
  if (!parsed.success) return null;
  return { step: parsed.data.step, values: parsed.data.values };
}

function upcastLegacyRoles(
  titles: readonly string[],
  years: string,
): SearchRoleValues[] {
  if (!titles.length) return emptyRoleRows();
  return titles.map((title) => ({ title, years }));
}

function parseLegacyDraft(value: string): OnboardingDraft | null {
  const parsed = legacyDraftSchema.safeParse(parseJson(value));
  if (!parsed.success) return null;
  const { roles, yearsExperience, ...values } = parsed.data.values;
  return {
    step: parsed.data.step,
    values: { ...values, roles: upcastLegacyRoles(roles, yearsExperience) },
  };
}

function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

export function clearOnboardingDraft(): void {
  removeKey(ONBOARDING_DRAFT_KEY);
  removeKey(LEGACY_DRAFT_KEY);
}

export function hasOnboardingDraft(): boolean {
  try {
    return [ONBOARDING_DRAFT_KEY, LEGACY_DRAFT_KEY].some(
      (key) => window.localStorage.getItem(key) !== null,
    );
  } catch {
    return false;
  }
}

function readLegacyDraft(value: string | null): OnboardingDraftSnapshot {
  if (value === null) return noDraft;
  const draft = parseLegacyDraft(value);
  if (!draft) {
    removeKey(LEGACY_DRAFT_KEY);
    return noDraft;
  }
  if (saveOnboardingDraft(draft)) removeKey(LEGACY_DRAFT_KEY);
  return { status: "ready", draft };
}

export function readOnboardingDraft(): OnboardingDraftSnapshot {
  let value: string | null;
  let legacyValue: string | null;
  try {
    value = window.localStorage.getItem(ONBOARDING_DRAFT_KEY);
    legacyValue =
      value === null ? window.localStorage.getItem(LEGACY_DRAFT_KEY) : null;
  } catch {
    return unavailable;
  }
  if (value === null) return readLegacyDraft(legacyValue);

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
