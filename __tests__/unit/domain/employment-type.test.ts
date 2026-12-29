import { describe, expect, it } from "vitest";
import { classifyEmploymentType } from "@/lib/domain/employment-type";

function classify(
  title: string,
  description: string | null = null,
  salaryPeriod: string | null = null,
) {
  return classifyEmploymentType({ title, description, salaryPeriod });
}

describe("classifyEmploymentType", () => {
  it("reads a contract from the title", () => {
    expect(classify("Frontend Engineer (6 month contract)")).toBe("contract");
    expect(classify("Contract Data Engineer")).toBe("contract");
    expect(classify("Backend Engineer - FTC")).toBe("contract");
    expect(classify("Freelance Designer")).toBe("contract");
  });

  it("reads a permanent role from the title", () => {
    expect(classify("Platform Engineer (Permanent)")).toBe("permanent");
  });

  it("treats a day rate as a contract", () => {
    expect(classify("Frontend Engineer", null, "day")).toBe("contract");
  });

  it("reads clear contract wording in the description", () => {
    expect(classify("Data Engineer", "This role is outside IR35.")).toBe(
      "contract",
    );
    expect(
      classify("Data Engineer", "A 12-month fixed-term role in London."),
    ).toBe("contract");
  });

  it("reads permanent wording in the description", () => {
    expect(
      classify("Data Engineer", "This is a permanent, full-time position."),
    ).toBe("permanent");
  });

  it("never reads an employment contract as a contract role", () => {
    expect(
      classify("Data Engineer", "You will sign an employment contract."),
    ).toBe("unknown");
  });

  it("stays unknown when the description says both", () => {
    expect(
      classify(
        "Data Engineer",
        "Open to permanent hires or a fixed-term contract.",
      ),
    ).toBe("unknown");
  });

  it("lets the title win over the description", () => {
    expect(
      classify("Contract Data Engineer", "A permanent team of engineers."),
    ).toBe("contract");
  });

  it("is unknown when nothing says", () => {
    expect(classify("Data Engineer", "Build pipelines.")).toBe("unknown");
  });
});
