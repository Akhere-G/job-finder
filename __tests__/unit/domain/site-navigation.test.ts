import { describe, expect, it } from "vitest";
import {
  currentNavigationHref,
  navigationLinks,
  usesReducedHeader,
} from "@/lib/domain/site-navigation";

const GUEST_LINKS = [
  { label: "New search", href: "/search" },
  { label: "Saved", href: "/saved" },
];

const MEMBER_LINKS = [
  { label: "Signals", href: "/signals" },
  { label: "New search", href: "/search" },
  { label: "Saved searches", href: "/searches" },
  { label: "Saved", href: "/saved" },
  { label: "Applications", href: "/applications" },
  { label: "Notifications", href: "/notifications" },
];

describe("navigation links", () => {
  it("offers a guest New search and Saved", () => {
    expect(navigationLinks("guest")).toEqual(GUEST_LINKS);
  });

  it("offers the guest links while the session is loading", () => {
    expect(navigationLinks("loading")).toEqual(GUEST_LINKS);
  });

  it("offers a member every signed-in destination in the mockup order", () => {
    expect(navigationLinks("member")).toEqual(MEMBER_LINKS);
  });
});

describe("current navigation link", () => {
  it.each([
    { pathname: "/search", href: "/search" },
    { pathname: "/jobs", href: "/search" },
    { pathname: "/jobs/abc", href: "/search" },
    { pathname: "/searches", href: "/searches" },
    { pathname: "/searches/new", href: "/searches" },
    { pathname: "/searches/x/runs/y", href: "/searches" },
    { pathname: "/signals", href: "/signals" },
    { pathname: "/saved", href: "/saved" },
    { pathname: "/applications", href: "/applications" },
    { pathname: "/applications/a1", href: "/applications" },
    { pathname: "/notifications", href: "/notifications" },
  ])("marks $href for a member on $pathname", ({ pathname, href }) => {
    expect(currentNavigationHref(pathname, navigationLinks("member"))).toBe(
      href,
    );
  });

  it.each([
    { pathname: "/search", href: "/search" },
    { pathname: "/jobs/abc", href: "/search" },
    { pathname: "/saved", href: "/saved" },
  ])("marks $href for a guest on $pathname", ({ pathname, href }) => {
    expect(currentNavigationHref(pathname, navigationLinks("guest"))).toBe(
      href,
    );
  });

  it.each(["/", "/settings", "/privacy", "/sign-in", "/onboarding"])(
    "marks nothing on %s, which has no nav link",
    (pathname) => {
      expect(
        currentNavigationHref(pathname, navigationLinks("member")),
      ).toBeNull();
    },
  );

  it.each(["/savedx", "/searchesque", "/jobsite", "/signalsx"])(
    "does not treat %s as inside a nav destination",
    (pathname) => {
      expect(
        currentNavigationHref(pathname, navigationLinks("member")),
      ).toBeNull();
    },
  );

  it("does not mark Saved searches for a guest, who has no such link", () => {
    expect(
      currentNavigationHref("/searches", navigationLinks("guest")),
    ).toBeNull();
  });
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
