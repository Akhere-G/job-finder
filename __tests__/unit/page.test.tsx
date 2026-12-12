import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "../../app/page";

test("Page", () => {
  render(<Page />);
  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "Find UK tech jobs",
    }),
  ).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Start a search" }).getAttribute("href"),
  ).toBe("/search");
});
