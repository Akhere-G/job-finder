import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOnboardingDraft,
  ONBOARDING_DRAFT_KEY,
  readOnboardingDraft,
  saveOnboardingDraft,
} from "@/lib/accounts/onboarding-draft";
import { defaultSearchValues } from "@/lib/search/search-query";

const values = {
  ...defaultSearchValues,
  roles: ["Data Engineer"],
  location: "bristol",
  skills: ["sql"],
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("onboarding draft store", () => {
  it("uses the versioned storage key", () => {
    expect(ONBOARDING_DRAFT_KEY).toBe("buzzscout:onboarding:v1");
  });

  it("reads no draft when nothing was saved", () => {
    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
  });

  it("saves the step and criteria values and reads them back", () => {
    expect(saveOnboardingDraft({ step: 3, values })).toBe(true);

    expect(
      JSON.parse(localStorage.getItem(ONBOARDING_DRAFT_KEY) ?? "null"),
    ).toEqual({
      version: 1,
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
    ["an unsupported version", JSON.stringify({ version: 2, step: 2, values })],
    ["a missing version", JSON.stringify({ step: 2, values })],
    ["a step outside 1 to 4", JSON.stringify({ version: 1, step: 5, values })],
    [
      "an unknown top-level key",
      JSON.stringify({ version: 1, step: 2, values, email: "a@example.com" }),
    ],
    [
      "personal fields among the values",
      JSON.stringify({
        version: 1,
        step: 2,
        values: { ...values, name: "Ada", email: "ada@example.com" },
      }),
    ],
    [
      "values of the wrong type",
      JSON.stringify({
        version: 1,
        step: 2,
        values: { ...values, roles: "Data" },
      }),
    ],
    ["a non-object", JSON.stringify(["draft"])],
  ])("discards %s and removes it from storage", (_description, raw) => {
    localStorage.setItem(ONBOARDING_DRAFT_KEY, raw);

    expect(readOnboardingDraft()).toEqual({ status: "ready", draft: null });
    expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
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
      JSON.stringify({ version: 1, step: 2, values: olderValues }),
    );

    expect(seniority).toBe("");
    expect(readOnboardingDraft()).toEqual({
      status: "ready",
      draft: { step: 2, values },
    });
  });
});
