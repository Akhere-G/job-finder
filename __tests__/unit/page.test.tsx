import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Page from "../../app/page";

vi.mock("@/components/catalogue/CatalogueCoverage", () => ({
  default: () => <p>Catalogue coverage</p>,
}));

afterEach(cleanup);

test("shows the approved landing headline and links to search", () => {
  render(<Page />);
  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "Stop job hunting. Start matching.",
    }),
  ).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Start a search" }).getAttribute("href"),
  ).toBe("/search");
});

test("offers Sign in and Get started, which goes to onboarding", () => {
  render(<Page />);
  expect(
    screen.getByRole("link", { name: "Sign in" }).getAttribute("href"),
  ).toBe("/sign-in");
  expect(
    screen.getByRole("link", { name: "Get started" }).getAttribute("href"),
  ).toBe("/onboarding");
});

test("shows the catalogue coverage below the calls to action", () => {
  render(<Page />);
  expect(screen.getByText("Catalogue coverage")).toBeDefined();
});
