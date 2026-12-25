import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOnboardingDraft,
  hasOnboardingDraft,
  ONBOARDING_DRAFT_KEY,
  readOnboardingDraft,
  saveOnboardingDraft,
} from "@/lib/accounts/onboarding-draft";
import { defaultSearchValues } from "@/lib/search/search-query";

const values = {
  ...defaultSearchValues,
  roles: [
    { title: "Data Engineer", years: "3" },
    { title: "Analyst", years: "" },
  ],
  location: "bristol",
  skills: ["sql"],
};

const LEGACY_DRAFT_KEY = "buzzscout:onboarding:v1";

const legacyValues = {
  roles: ["Data Engineer", "Analyst"],
  location: "bristol",
  workMode: "unspecified",
  yearsExperience: "4",
  minSalary: "",
  salaryPeriod: "year",
  salaryCurrency: "GBP",
  skills: ["sql"],
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("onboarding draft store", () => {
  it("uses the versioned storage key", () => {
    expect(ONBOARDING_DRAFT_KEY).toBe("buzzscout:onboarding:v2");
  });

  it("reads no draft when nothing was saved", () => {
    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
  });

  it("saves the step and criteria values and reads them back", () => {
    expect(saveOnboardingDraft({ step: 3, values })).toBe(true);

    expect(
      JSON.parse(localStorage.getItem(ONBOARDING_DRAFT_KEY) ?? "null"),
    ).toEqual({
      version: 2,
      step: 3,
      values,
    });
    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 3, values },
    });
  });

  it("replaces the previous draft and clears it on request", () => {
    saveOnboardingDraft({ step: 2, values });
    saveOnboardingDraft({ step: 4, values: { ...values, location: "london" } });

    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 4, values: { ...values, location: "london" } },
    });

    clearOnboardingDraft();

    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
  });

  it.each([
    ["corrupt JSON", "{"],
    ["an unsupported version", JSON.stringify({ version: 3, step: 2, values })],
    ["a missing version", JSON.stringify({ step: 2, values })],
    ["a step outside 1 to 4", JSON.stringify({ version: 2, step: 5, values })],
    [
      "an unknown top-level key",
      JSON.stringify({ version: 2, step: 2, values, email: "a@example.com" }),
    ],
    [
      "personal fields among the values",
      JSON.stringify({
        version: 2,
        step: 2,
        values: { ...values, name: "Ada", email: "ada@example.com" },
      }),
    ],
    [
      "values of the wrong type",
      JSON.stringify({
        version: 2,
        step: 2,
        values: { ...values, roles: ["Data Engineer"] },
      }),
    ],

    ["a non-object", JSON.stringify(["draft"])],
  ])("discards %s and removes it from storage", (_description, raw) => {
    localStorage.setItem(ONBOARDING_DRAFT_KEY, raw);

    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it("moves a version 1 draft to version 2, copying its years to every role", () => {
    localStorage.setItem(
      LEGACY_DRAFT_KEY,
      JSON.stringify({ version: 1, step: 3, values: legacyValues }),
    );
    const upcast = {
      ...defaultSearchValues,
      location: "bristol",
      skills: ["sql"],
      roles: [
        { title: "Data Engineer", years: "4" },
        { title: "Analyst", years: "4" },
      ],
    };

    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 3, values: upcast },
    });
    expect(
      JSON.parse(localStorage.getItem(ONBOARDING_DRAFT_KEY) ?? "null"),
    ).toEqual({ version: 2, step: 3, values: upcast });
    expect(localStorage.getItem(LEGACY_DRAFT_KEY)).toBeNull();
  });

  it("moves a version 1 draft without roles to one empty role row", () => {
    localStorage.setItem(
      LEGACY_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        step: 1,
        values: { ...legacyValues, roles: [], yearsExperience: "" },
      }),
    );

    expect(readOnboardingDraft().draft?.values.roles).toEqual([
      { title: "", years: "" },
    ]);
  });

  it("moves a version 2 draft without roles to one empty role row", () => {
    localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version: 2, step: 1, values: { ...values, roles: [] } }),
    );

    expect(readOnboardingDraft().draft?.values.roles).toEqual([
      { title: "", years: "" },
    ]);
  });

  it("drops a draft with more than five roles", () => {
    const role = { title: "Data Engineer", years: "" };
    localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({
        version: 2,
        step: 1,
        values: { ...values, roles: Array(6).fill(role) },
      }),
    );

    expect(readOnboardingDraft().draft).toBeNull();
  });

  it("prefers the version 2 draft when both keys hold one", () => {
    saveOnboardingDraft({ step: 4, values });
    localStorage.setItem(
      LEGACY_DRAFT_KEY,
      JSON.stringify({ version: 1, step: 2, values: legacyValues }),
    );

    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 4, values },
    });
  });

  it("discards both drafts when the version 2 draft is corrupt, so a later read finds none", () => {
    localStorage.setItem(ONBOARDING_DRAFT_KEY, "{");
    localStorage.setItem(
      LEGACY_DRAFT_KEY,
      JSON.stringify({ version: 1, step: 2, values: legacyValues }),
    );

    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_DRAFT_KEY)).toBeNull();
    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
  });

  it("returns the moved version 1 draft and keeps the version 1 key when saving version 2 fails", () => {
    const legacy = JSON.stringify({
      version: 1,
      step: 3,
      values: legacyValues,
    });
    localStorage.setItem(LEGACY_DRAFT_KEY, legacy);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });

    expect(readOnboardingDraft().draft?.values.roles).toEqual([
      { title: "Data Engineer", years: "4" },
      { title: "Analyst", years: "4" },
    ]);
    expect(localStorage.getItem(LEGACY_DRAFT_KEY)).toBe(legacy);
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it("discards a corrupt version 1 draft and removes it from storage", () => {
    localStorage.setItem(LEGACY_DRAFT_KEY, "{");

    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
    expect(localStorage.getItem(LEGACY_DRAFT_KEY)).toBeNull();
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it.each([
    ["the version 2 key", ONBOARDING_DRAFT_KEY],
    ["the version 1 key", LEGACY_DRAFT_KEY],
  ])("reports a draft when %s holds a value", (_name, key) => {
    expect(hasOnboardingDraft()).toBe(false);

    localStorage.setItem(key, "{}");

    expect(hasOnboardingDraft()).toBe(true);
  });

  it("reports unavailable storage without throwing when storage access is blocked", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });

    expect(readOnboardingDraft()).toEqual({
      status: "unavailable",
      draft: null,
    });
    expect(saveOnboardingDraft({ step: 2, values })).toBe(false);
    expect(() => clearOnboardingDraft()).not.toThrow();
  });

  it("returns false when a save is refused because storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });

    expect(saveOnboardingDraft({ step: 2, values })).toBe(false);
    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
  });

  it("does not throw when removing the draft fails", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });

    expect(() => clearOnboardingDraft()).not.toThrow();
  });

  it("reads a draft saved before levels existed with no level chosen", () => {
    const { seniority, ...olderValues } = values;
    localStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ version: 2, step: 2, values: olderValues }),
    );

    expect(seniority).toBe("");
    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 2, values },
    });
  });
});
