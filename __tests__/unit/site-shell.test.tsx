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
const LOADING = { data: null, isPending: true };
const SIGNED_IN = {
  data: { user: { id: "user-1", email: "candidate@example.com" } },
  isPending: false,
};
const MEMBER_NAV = ["Jobs", "Search", "Applications", "Employers"];
const SIGN_OUT_FAILED = "Couldn’t sign you out. Try again.";

beforeEach(() => {
  usePathname.mockReturnValue("/search");
  useSession.mockReturnValue(SIGNED_OUT);
  signOut.mockResolvedValue({ data: { success: true }, error: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function header() {
  return within(screen.getByRole("banner"));
}

function mainNavigation() {
  return within(header().getByRole("navigation", { name: "Main" }));
}

function hrefsOf(name: string) {
  return header()
    .getAllByRole("link", { name })
    .map((link) => link.getAttribute("href"));
}

function accountMenuButton() {
  return screen.getByRole("button", { name: "Account menu" });
}

function openAccountMenu() {
  const trigger = accountMenuButton();
  fireEvent.click(trigger);
  const popupId = trigger.getAttribute("aria-controls") ?? "";
  const popup = document.getElementById(popupId);
  if (!popup) throw new Error("The account menu popup is not rendered");
  return { trigger, popup: within(popup) };
}

function pressOutside(element: HTMLElement) {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.pointerUp(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element);
}

test("a guest sees Search, marked current on a job page, and Employers, plus Sign in and Get started", () => {
  usePathname.mockReturnValue("/jobs/abc");
  render(<SiteHeader />);

  expect(
    header().getByRole("link", { name: "BuzzScout" }).getAttribute("href"),
  ).toBe("/");
  const nav = mainNavigation();
  const search = nav.getByRole("link", { name: "Search" });
  expect(search.getAttribute("href")).toBe("/search");
  expect(search.getAttribute("aria-current")).toBe("page");
  expect(
    nav.getByRole("link", { name: "Employers" }).getAttribute("href"),
  ).toBe("/employers");
  expect(nav.queryByRole("link", { name: "Jobs" })).toBeNull();
  expect(nav.queryByRole("link", { name: "Applications" })).toBeNull();

  expect(new Set(hrefsOf("Sign in"))).toEqual(new Set(["/sign-in"]));
  expect(new Set(hrefsOf("Get started"))).toEqual(
    new Set(["/sign-up?next=/profile/setup"]),
  );
  expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
});

test("while the session loads the header offers neither Sign in, Get started nor the account menu", () => {
  useSession.mockReturnValue(LOADING);
  render(<SiteHeader />);

  expect(header().queryByRole("link", { name: "Sign in" })).toBeNull();
  expect(header().queryByRole("link", { name: "Get started" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
  expect(mainNavigation().getByRole("link", { name: "Search" })).toBeDefined();
});

test("a member sees Jobs, Search, Applications and Employers with only the owning link marked current", () => {
  useSession.mockReturnValue(SIGNED_IN);
  usePathname.mockReturnValue("/jobs/abc");
  render(<SiteHeader />);

  const links = mainNavigation().getAllByRole("link");
  expect(links.map((link) => link.textContent?.trim())).toEqual(MEMBER_NAV);
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/jobs",
    "/search",
    "/applications",
    "/employers",
  ]);
  const current = links.filter(
    (link) => link.getAttribute("aria-current") === "page",
  );
  expect(current.map((link) => link.textContent?.trim())).toEqual(["Jobs"]);
  expect(header().queryByRole("link", { name: "Sign in" })).toBeNull();
  expect(header().queryByRole("link", { name: "Get started" })).toBeNull();
});

test("the account menu button shows the email's initial and is closed at first", () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);

  const trigger = accountMenuButton();
  expect(trigger.textContent?.trim()).toBe("C");
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(trigger.getAttribute("aria-controls")).toBeTruthy();
  expect(screen.queryByText(/Signed in as/)).toBeNull();
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
});

test("opening the account menu shows who is signed in, Notifications, Profile, Settings, Privacy and Sign out", () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);

  const { trigger, popup } = openAccountMenu();

  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(popup.getByText("Signed in as candidate@example.com")).toBeDefined();
  expect(popup.getByRole("heading", { name: "Notifications" })).toBeDefined();
  expect(
    popup.getByRole("link", { name: "Profile" }).getAttribute("href"),
  ).toBe("/profile");
  expect(
    popup.getByRole("link", { name: "Settings" }).getAttribute("href"),
  ).toBe("/settings");
  expect(
    popup.getByRole("link", { name: "Privacy" }).getAttribute("href"),
  ).toBe("/privacy");
  expect(popup.getByRole("button", { name: "Sign out" })).toBeDefined();
  expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
});

test("Escape closes the account menu and returns focus to its button", () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);
  const { trigger, popup } = openAccountMenu();
  const settings = popup.getByRole("link", { name: "Settings" });
  settings.focus();

  fireEvent.keyDown(settings, { key: "Escape" });

  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("pressing outside the account menu closes it, and pressing inside does not", () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(
    <>
      <SiteHeader />
      <button type="button">Elsewhere</button>
    </>,
  );
  const { trigger, popup } = openAccountMenu();

  pressOutside(popup.getByText("Signed in as candidate@example.com"));
  expect(trigger.getAttribute("aria-expanded")).toBe("true");

  pressOutside(screen.getByRole("button", { name: "Elsewhere" }));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
});

test("signing out ends the session and returns to the landing page", async () => {
  useSession.mockReturnValue(SIGNED_IN);
  render(<SiteHeader />);
  const { popup } = openAccountMenu();

  fireEvent.click(popup.getByRole("button", { name: "Sign out" }));

  await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalled();
});

test("a failed sign-out keeps the person on the page and says so", async () => {
  useSession.mockReturnValue(SIGNED_IN);
  signOut.mockResolvedValue({
    data: null,
    error: { status: 500, message: "Server error" },
  });
  render(<SiteHeader />);
  const { popup } = openAccountMenu();

  fireEvent.click(popup.getByRole("button", { name: "Sign out" }));

  expect((await screen.findByRole("alert")).textContent).toContain(
    SIGN_OUT_FAILED,
  );
  expect(push).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
});

test("the Menu button toggles the main navigation it controls", () => {
  render(<SiteHeader />);

  const menu = header().getByRole("button", { name: "Menu" });
  const nav = header().getByRole("navigation", { name: "Main" });
  expect(nav.id).toBeTruthy();
  expect(menu.getAttribute("aria-controls")).toBe(nav.id);
  expect(menu.getAttribute("aria-expanded")).toBe("false");

  fireEvent.click(menu);
  expect(menu.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(menu);
  expect(menu.getAttribute("aria-expanded")).toBe("false");
});

test("the expanded guest navigation holds Sign in and Get started", () => {
  render(<SiteHeader />);

  fireEvent.click(header().getByRole("button", { name: "Menu" }));

  const nav = mainNavigation();
  expect(nav.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(
    "/sign-in",
  );
  expect(
    nav.getByRole("link", { name: "Get started" }).getAttribute("href"),
  ).toBe("/sign-up?next=/profile/setup");
});

test("the expanded navigation closes when the page changes", () => {
  const { rerender } = render(<SiteHeader />);
  fireEvent.click(header().getByRole("button", { name: "Menu" }));
  expect(
    header()
      .getByRole("button", { name: "Menu" })
      .getAttribute("aria-expanded"),
  ).toBe("true");

  usePathname.mockReturnValue("/saved");
  rerender(<SiteHeader />);

  expect(
    header()
      .getByRole("button", { name: "Menu" })
      .getAttribute("aria-expanded"),
  ).toBe("false");
});

test("an old onboarding address keeps the full header", () => {
  useSession.mockReturnValue(SIGNED_IN);
  usePathname.mockReturnValue("/onboarding");
  render(<SiteHeader />);

  expect(screen.getByRole("button", { name: "Account menu" })).toBeTruthy();
  expect(header().queryByRole("link", { name: "Exit setup" })).toBeNull();
});

test("the footer draws the honeycomb art once, hidden from assistive technology", () => {
  render(<SiteFooter />);

  const art = screen
    .getByRole("contentinfo")
    .querySelectorAll("svg[data-slot='honeycomb-ground']");
  expect(art).toHaveLength(1);
  expect(art[0].getAttribute("aria-hidden")).toBe("true");
});

test("the footer describes BuzzScout and links to Privacy, How it works and Employers we cover", () => {
  render(<SiteFooter />);

  const footer = within(screen.getByRole("contentinfo"));
  expect(
    footer.getByText(
      /^BuzzScout — UK tech roles from employers['’] own job boards\.$/,
    ),
  ).toBeDefined();
  const nav = within(footer.getByRole("navigation", { name: "Footer" }));
  const links = nav.getAllByRole("link");
  expect(
    links.map((link) => [link.textContent?.trim(), link.getAttribute("href")]),
  ).toEqual([
    ["Privacy", "/privacy"],
    ["How it works", "/#how-it-works"],
    ["Employers we cover", "/employers"],
  ]);
});
