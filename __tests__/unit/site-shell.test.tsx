import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import SiteFooter from "@/app/SiteFooter";
import SiteHeader from "@/app/SiteHeader";

const { usePathname, push, refresh, useSession, signOut } = vi.hoisted(() => ({
  usePathname: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  useSession: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname,
  useRouter: () => ({ push, refresh }),
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession, signOut },
}));

const SIGNED_OUT = { data: null, isPending: false };
const SIGNED_IN = {
  data: { user: { id: "user-1", email: "candidate@example.com" } },
  isPending: false,
};

beforeEach(() => {
  usePathname.mockReturnValue("/search");
  useSession.mockReturnValue(SIGNED_OUT);
  signOut.mockResolvedValue({ data: { success: true }, error: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function mainNavigation() {
  const header = within(screen.getByRole("banner"));
  return within(header.getByRole("navigation", { name: "Main" }));
}

test("signed-out header keeps Search and Saved, marks the current page and offers Sign in", () => {
  render(<SiteHeader />);

  const header = within(screen.getByRole("banner"));
  expect(
    header.getByRole("link", { name: "BuzzScout" }).getAttribute("href"),
  ).toBe("/");

  const nav = mainNavigation();
  const search = nav.getByRole("link", { name: "Search" });
  expect(search.getAttribute("href")).toBe("/search");
  expect(search.getAttribute("aria-current")).toBe("page");
  const saved = nav.getByRole("link", { name: "Saved" });
  expect(saved.getAttribute("href")).toBe("/saved");
  expect(saved.getAttribute("aria-current")).toBeNull();
  expect(nav.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(
    "/sign-in",
  );
  expect(nav.queryByRole("link", { name: "Searches" })).toBeNull();
  expect(nav.queryByRole("link", { name: "Applications" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
});

test("header does not offer Sign in while the session is still loading", () => {
  useSession.mockReturnValue({ data: null, isPending: true });
  render(<SiteHeader />);

  expect(mainNavigation().queryByRole("link", { name: "Sign in" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
});

test("signed-in header links to each signed-in page and marks the current one", () => {
  useSession.mockReturnValue(SIGNED_IN);
  usePathname.mockReturnValue("/applications");
  render(<SiteHeader />);

  const nav = mainNavigation();
  const hrefs = {
    Search: "/search",
    Searches: "/searches",
    Saved: "/saved",
    Applications: "/applications",
  };
  for (const [name, href] of Object.entries(hrefs)) {
    expect(nav.getByRole("link", { name }).getAttribute("href")).toBe(href);
  }
  expect(
    nav
      .getByRole("link", { name: "Applications" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(nav.queryByRole("link", { name: "Sign in" })).toBeNull();
});

test("the account menu opens to Settings and Sign out, and Escape closes it", () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);

  const trigger = screen.getByRole("button", { name: "Account" });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();

  fireEvent.click(trigger);

  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(
    screen.getByRole("link", { name: "Settings" }).getAttribute("href"),
  ).toBe("/settings");
  expect(screen.getByRole("button", { name: "Sign out" })).toBeDefined();

  fireEvent.keyDown(trigger.parentElement as HTMLElement, { key: "Escape" });

  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

test("signing out ends the session and returns to the landing page", async () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);

  fireEvent.click(screen.getByRole("button", { name: "Account" }));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalled();
});

test("footer links to Privacy", () => {
  render(<SiteFooter />);

  const footer = within(screen.getByRole("contentinfo"));
  expect(
    footer.getByRole("link", { name: "Privacy" }).getAttribute("href"),
  ).toBe("/privacy");
});
