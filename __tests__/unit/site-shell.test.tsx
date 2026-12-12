import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import SiteFooter from "@/app/site-footer";
import SiteHeader from "@/app/site-header";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));

afterEach(cleanup);

test("header links to home, Search and Saved and marks the current page", () => {
  usePathname.mockReturnValue("/search");
  render(<SiteHeader />);

  const header = within(screen.getByRole("banner"));
  expect(
    header.getByRole("link", { name: "BuzzScout" }).getAttribute("href"),
  ).toBe("/");

  const nav = within(header.getByRole("navigation", { name: "Main" }));
  const search = nav.getByRole("link", { name: "Search" });
  const saved = nav.getByRole("link", { name: "Saved" });
  expect(search.getAttribute("href")).toBe("/search");
  expect(search.getAttribute("aria-current")).toBe("page");
  expect(saved.getAttribute("href")).toBe("/saved");
  expect(saved.getAttribute("aria-current")).toBeNull();
});

test("footer links to Privacy", () => {
  render(<SiteFooter />);

  const footer = within(screen.getByRole("contentinfo"));
  expect(
    footer.getByRole("link", { name: "Privacy" }).getAttribute("href"),
  ).toBe("/privacy");
});
