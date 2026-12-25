import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JobRow } from "@/components/jobs/JobRow";

afterEach(() => {
  cleanup();
});

const JOB = {
  title: "Backend Engineer",
  href: "/jobs/10000000-0000-4000-8000-000000000001",
  employerName: "Acme",
  facts: ["London, UK", "Hybrid", "£52,000–£65,000 per year"],
};
const MENU_NAME = "More actions for Backend Engineer at Acme";
const APPLY_URL = "https://job-boards.greenhouse.io/acme/jobs/1";

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: MENU_NAME }));
  return screen.getByRole("menu");
}

describe("JobRow", () => {
  it("shows the title link, employer and facts", () => {
    render(<JobRow {...JOB} applyUrl={null} />);

    const heading = screen.getByRole("heading", { level: 3 });
    expect(
      within(heading)
        .getByRole("link", { name: "Backend Engineer" })
        .getAttribute("href"),
    ).toBe(JOB.href);
    for (const text of ["Acme", ...JOB.facts]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
  });

  it("puts View job and the approved apply link in the actions menu", () => {
    render(<JobRow {...JOB} applyUrl={APPLY_URL} />);

    const menu = openMenu();

    expect(
      within(menu)
        .getByRole("menuitem", { name: "View job" })
        .getAttribute("href"),
    ).toBe(JOB.href);
    const apply = within(menu).getByRole("menuitem", {
      name: /Apply on Acme.*opens in a new tab/,
    });
    expect(apply.getAttribute("href")).toBe(APPLY_URL);
  });

  it("offers no apply link without an approved https link", () => {
    render(<JobRow {...JOB} applyUrl="http://example.com/job" />);

    const menu = openMenu();

    expect(
      within(menu).queryByRole("menuitem", { name: /Apply on/ }),
    ).toBeNull();
  });

  it("adds the context's own menu items after the standard ones", () => {
    const onRemove = vi.fn();
    render(
      <JobRow
        {...JOB}
        applyUrl={null}
        menuItems={[
          {
            kind: "button",
            label: "Remove from Applications",
            onSelect: onRemove,
            tone: "danger",
          },
        ]}
      />,
    );

    const menu = openMenu();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["View job", "Remove from Applications"]);
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Remove from Applications" }),
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("renders the verdict, badges, reason and watch-out slots", () => {
    render(
      <JobRow
        {...JOB}
        applyUrl={null}
        verdict={<span>Strong match</span>}
        badges={<span>Role closed</span>}
        reason="Your React and TypeScript match what they ask for."
        watchOut="Asks for 5 years; you have 3."
      />,
    );

    for (const text of [
      "Strong match",
      "Role closed",
      "Your React and TypeScript match what they ask for.",
      "Asks for 5 years; you have 3.",
    ]) {
      expect(screen.getByText(text, { exact: false })).toBeTruthy();
    }
  });

  it("places a Save control before the menu on Jobs and Search", () => {
    render(
      <JobRow
        {...JOB}
        applyUrl={null}
        trailing={
          <button type="button" aria-pressed="false">
            Save
          </button>
        }
      />,
    );

    const buttons = screen
      .getAllByRole("button")
      .map((button) => button.textContent || button.getAttribute("aria-label"));
    expect(buttons).toEqual(["Save", MENU_NAME]);
  });

  it("places the updated date and a status select before the menu on Applications", () => {
    render(
      <JobRow
        {...JOB}
        applyUrl={null}
        trailing={
          <>
            <span>Updated 9 Dec</span>
            <select
              aria-label="Status for Backend Engineer at Acme"
              defaultValue="applied"
            >
              <option value="applied">Applied</option>
            </select>
          </>
        }
      />,
    );

    expect(screen.getByText("Updated 9 Dec")).toBeTruthy();
    expect(
      screen.getByRole("combobox", {
        name: "Status for Backend Engineer at Acme",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: MENU_NAME })).toBeTruthy();
  });

  it("renders provider text as text, never as markup", () => {
    const { container } = render(
      <JobRow
        {...JOB}
        title="<b>Engineer</b>"
        employerName="<img src=x onerror=alert(1)>"
        applyUrl={null}
      />,
    );

    expect(screen.getByRole("link", { name: "<b>Engineer</b>" })).toBeTruthy();
    expect(container.querySelector("b, img")).toBeNull();
  });
});
