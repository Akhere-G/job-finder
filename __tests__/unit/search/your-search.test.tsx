import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { YourSearch } from "@/app/jobs/your-search";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import { DEFAULT_RESULT_VIEW } from "@/lib/search/result-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

function rows(section: HTMLElement) {
  return Array.from(section.querySelectorAll("dl > div"), (row) => [
    row.querySelector("dt")?.textContent,
    row.querySelector("dd")?.textContent,
  ]);
}

describe("your search", () => {
  it("lists only what was asked for and keeps it when editing", () => {
    const criteria = searchCriteriaSchema.parse({
      roles: [{ title: "Backend Engineer" }, { title: "Platform Engineer" }],
      location: "london",
      workMode: "unspecified",
      skills: ["Go"],
    });

    render(
      <YourSearch
        criteria={criteria}
        view={DEFAULT_RESULT_VIEW}
        saveAction={null}
      />,
    );

    const section = screen.getByRole("region", { name: "Your search" });
    expect(rows(section)).toEqual([
      ["Roles", "Backend Engineer, Platform Engineer"],
      ["Location", "London"],
      ["Skills", "Go"],
    ]);
    expect(
      within(section)
        .getByRole("link", { name: "Edit search" })
        .getAttribute("href"),
    ).toBe(
      "/search?roles=Backend+Engineer&roles=Platform+Engineer&location=london&workMode=unspecified&skills=Go",
    );
  });
});
