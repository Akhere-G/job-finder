import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BackToResults } from "@/app/jobs/job-presentation";
import { searchCriteriaSchema } from "@/lib/search/criteria";

afterEach(cleanup);

describe("back to results", () => {
  it("returns to the search the job came from", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: ["Backend Engineer"],
      location: "london",
      workMode: "hybrid",
    });

    render(<BackToResults criteria={criteria} />);

    expect(
      screen
        .getByRole("link", { name: /Back to Backend Engineer results/ })
        .getAttribute("href"),
    ).toBe("/jobs?roles=Backend+Engineer&location=london&workMode=hybrid");
  });

  it("goes to the results page when the job was opened without a search", () => {
    render(<BackToResults criteria={null} />);

    expect(
      screen
        .getByRole("link", { name: "Back to results" })
        .getAttribute("href"),
    ).toBe("/jobs");
  });
});
