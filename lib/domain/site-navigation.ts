export type Visitor = "guest" | "member" | "loading";

export type NavigationLink = { label: string; href: string };

const NEW_SEARCH: NavigationLink = { label: "New search", href: "/search" };
const SAVED_SEARCHES: NavigationLink = {
  label: "Saved searches",
  href: "/searches",
};
const SAVED: NavigationLink = { label: "Saved", href: "/saved" };

const GUEST_LINKS: readonly NavigationLink[] = [NEW_SEARCH, SAVED];

const MEMBER_LINKS: readonly NavigationLink[] = [
  { label: "Signals", href: "/signals" },
  NEW_SEARCH,
  SAVED_SEARCHES,
  SAVED,
  { label: "Applications", href: "/applications" },
  { label: "Notifications", href: "/notifications" },
];

const OWNING_HREFS: readonly { section: string; href: string }[] = [
  { section: "/jobs", href: NEW_SEARCH.href },
];

const REDUCED_HEADER_SECTION = "/onboarding";

function isWithin(pathname: string, section: string): boolean {
  return pathname === section || pathname.startsWith(`${section}/`);
}

export function navigationLinks(visitor: Visitor): NavigationLink[] {
  return [...(visitor === "member" ? MEMBER_LINKS : GUEST_LINKS)];
}

function owningHref(pathname: string): string {
  for (const { section, href } of OWNING_HREFS) {
    if (isWithin(pathname, section)) return href;
  }
  return pathname;
}

export function currentNavigationHref(
  pathname: string,
  links: readonly NavigationLink[],
): string | null {
  const path = owningHref(pathname);
  for (const { href } of links) {
    if (isWithin(path, href)) return href;
  }
  return null;
}

export function usesReducedHeader(pathname: string): boolean {
  return isWithin(pathname, REDUCED_HEADER_SECTION);
}
