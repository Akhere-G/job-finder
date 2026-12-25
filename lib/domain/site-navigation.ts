export type Visitor = "guest" | "member" | "loading";

export type NavigationLink = { label: string; href: string };

const JOBS: NavigationLink = { label: "Jobs", href: "/jobs" };
const SEARCH: NavigationLink = { label: "Search", href: "/search" };
const APPLICATIONS: NavigationLink = {
  label: "Applications",
  href: "/applications",
};

const GUEST_LINKS: readonly NavigationLink[] = [SEARCH];

const MEMBER_LINKS: readonly NavigationLink[] = [JOBS, SEARCH, APPLICATIONS];

const FALLBACK_HREFS: readonly { section: string; href: string }[] = [
  { section: JOBS.href, href: SEARCH.href },
];

const REDUCED_HEADER_SECTION = "/onboarding";

function isWithin(pathname: string, section: string): boolean {
  return pathname === section || pathname.startsWith(`${section}/`);
}

export function navigationLinks(visitor: Visitor): NavigationLink[] {
  return [...(visitor === "member" ? MEMBER_LINKS : GUEST_LINKS)];
}

function linkContaining(
  pathname: string,
  links: readonly NavigationLink[],
): string | null {
  for (const { href } of links) {
    if (isWithin(pathname, href)) return href;
  }
  return null;
}

export function currentNavigationHref(
  pathname: string,
  links: readonly NavigationLink[],
): string | null {
  const direct = linkContaining(pathname, links);
  if (direct) return direct;
  for (const { section, href } of FALLBACK_HREFS) {
    if (isWithin(pathname, section)) return linkContaining(href, links);
  }
  return null;
}

export function usesReducedHeader(pathname: string): boolean {
  return isWithin(pathname, REDUCED_HEADER_SECTION);
}
