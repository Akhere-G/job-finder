import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Page from "../../app/page";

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
