import { describe, expect, it } from "vitest";
import {
  currentNavigationHref,
  navigationLinks,
  usesReducedHeader,
} from "@/lib/domain/site-navigation";

const GUEST_LINKS = [{ label: "Search", href: "/search" }];

const MEMBER_LINKS = [
  { label: "Jobs", href: "/jobs" },
  { label: "Search", href: "/search" },
  { label: "Applications", href: "/applications" },
];

describe("navigation links", () => {
  it("offers a guest Search only", () => {
    expect(navigationLinks("guest")).toEqual(GUEST_LINKS);
  });

  it("offers the guest links while the session is loading", () => {
    expect(navigationLinks("loading")).toEqual(GUEST_LINKS);
  });

  it("offers a member Jobs, Search and Applications", () => {
    expect(navigationLinks("member")).toEqual(MEMBER_LINKS);
  });
});

describe("current navigation link", () => {
  it.each([
    { pathname: "/jobs", href: "/jobs" },
    { pathname: "/jobs/abc", href: "/jobs" },
    { pathname: "/search", href: "/search" },
    { pathname: "/applications", href: "/applications" },
    { pathname: "/applications/a1", href: "/applications" },
  ])("marks $href for a member on $pathname", ({ pathname, href }) => {
    expect(currentNavigationHref(pathname, navigationLinks("member"))).toBe(
      href,
    );
  });

  it.each([
    { pathname: "/search", href: "/search" },
    { pathname: "/jobs/abc", href: "/search" },
  ])("marks $href for a guest on $pathname", ({ pathname, href }) => {
    expect(currentNavigationHref(pathname, navigationLinks("guest"))).toBe(
      href,
    );
  });

  it.each(["/", "/settings", "/profile", "/privacy", "/sign-in"])(
    "marks nothing on %s, which has no nav link",
    (pathname) => {
      expect(
        currentNavigationHref(pathname, navigationLinks("member")),
      ).toBeNull();
    },
  );

  it.each(["/jobsite", "/searchx", "/applicationsx"])(
    "does not treat %s as inside a nav destination",
    (pathname) => {
      expect(
        currentNavigationHref(pathname, navigationLinks("member")),
      ).toBeNull();
    },
  );
});

describe("reduced header", () => {
  it.each(["/onboarding", "/onboarding/", "/onboarding/complete"])(
    "uses the reduced header on %s",
    (pathname) => {
      expect(usesReducedHeader(pathname)).toBe(true);
    },
  );

  it.each(["/", "/search", "/onboardingx", "/sign-in", "/settings"])(
    "uses the full header on %s",
    (pathname) => {
      expect(usesReducedHeader(pathname)).toBe(false);
    },
  );
});
