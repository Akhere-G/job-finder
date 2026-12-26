import { describe, expect, it } from "vitest";
import {
  CUSTOM_SALARY,
  SALARY_FLOORS,
  salaryChoice,
  salaryChoiceLabel,
  salaryFromChoice,
} from "@/lib/search/salary-floors";

const yearly = { salaryPeriod: "year", salaryCurrency: "GBP" };

describe("salaryChoice", () => {
  it("is Any when no minimum salary is set", () => {
    expect(salaryChoice({ minSalary: "", ...yearly })).toBe("");
  });

  it("picks the matching floor for a yearly amount in pounds", () => {
    expect(salaryChoice({ minSalary: "50000", ...yearly })).toBe("50000");
  });

  it("keeps any other amount, period or currency as its own choice", () => {
    expect(salaryChoice({ minSalary: "45000", ...yearly })).toBe(CUSTOM_SALARY);
    expect(
      salaryChoice({
        minSalary: "450",
        salaryPeriod: "day",
        salaryCurrency: "GBP",
      }),
    ).toBe(CUSTOM_SALARY);
    expect(
      salaryChoice({
        minSalary: "50000",
        salaryPeriod: "year",
        salaryCurrency: "EUR",
      }),
    ).toBe(CUSTOM_SALARY);
  });

  it("drops an amount that is not a whole number", () => {
    expect(salaryChoice({ minSalary: "lots", ...yearly })).toBe("");
  });
});

describe("salaryFromChoice", () => {
  const custom = {
    minSalary: "450",
    salaryPeriod: "day",
    salaryCurrency: "EUR",
  };

  it("turns a floor into a yearly amount in pounds", () => {
    expect(salaryFromChoice(String(SALARY_FLOORS[0]), custom)).toEqual({
      minSalary: String(SALARY_FLOORS[0]),
      ...yearly,
    });
  });

  it("clears the amount for Any", () => {
    expect(salaryFromChoice("", custom).minSalary).toBe("");
  });

  it("keeps the original amount, period and currency for the custom choice", () => {
    expect(salaryFromChoice(CUSTOM_SALARY, custom)).toEqual(custom);
  });
});

describe("salaryChoiceLabel", () => {
  it("shortens yearly amounts to thousands", () => {
    expect(salaryChoiceLabel({ minSalary: "45000", ...yearly })).toBe("£45k+");
  });

  it("names the period and currency when they differ", () => {
    expect(
      salaryChoiceLabel({
        minSalary: "450",
        salaryPeriod: "day",
        salaryCurrency: "EUR",
      }),
    ).toBe("€450+ a day");
  });
});
