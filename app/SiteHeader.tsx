"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { SavedJobsImport } from "@/components/applications/SavedJobsImport";
import { authClient } from "@/lib/auth/client";
import AccountMenu from "./AccountMenu";

type NavLink = { label: string; href: string };

const guestLinks: NavLink[] = [
  { label: "Search", href: "/search" },
  { label: "Saved", href: "/saved" },
];

const memberLinks: NavLink[] = [
  { label: "Search", href: "/search" },
  { label: "Signals", href: "/signals" },
  { label: "Searches", href: "/searches" },
  { label: "Saved", href: "/saved" },
  { label: "Applications", href: "/applications" },
  { label: "Notifications", href: "/notifications" },
];

const signInLink: NavLink = { label: "Sign in", href: "/sign-in" };

type Visitor = "loading" | "guest" | "member";

function linksFor(visitor: Visitor): NavLink[] {
  if (visitor === "member") return memberLinks;
  if (visitor === "guest") return [...guestLinks, signInLink];
  return guestLinks;
}

function SiteNavigation({
  pathname,
  visitor = "loading",
}: {
  pathname?: string;
  visitor?: Visitor;
}) {
  return (
    <>
      <nav aria-label="Main" className="flex flex-wrap gap-1">
        {linksFor(visitor).map(({ label, href }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className="hover:bg-background aria-[current=page]:bg-primary inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold"
          >
            {label}
          </Link>
        ))}
      </nav>
      {visitor === "member" && (
        <>
          <AccountMenu />
          <SavedJobsImport autoOpen />
        </>
      )}
    </>
  );
}

function visitorFrom({
  data,
  isPending,
}: ReturnType<typeof authClient.useSession>): Visitor {
  if (isPending) return "loading";
  return data ? "member" : "guest";
}

function CurrentSiteNavigation() {
  const visitor = visitorFrom(authClient.useSession());
  return <SiteNavigation pathname={usePathname()} visitor={visitor} />;
}

export default function SiteHeader() {
  return (
    <header className="border-divider bg-surface border-b">
      <div className="site-content flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-md text-xl font-bold tracking-tight"
        >
          <Image src="/icon.svg" alt="" width={28} height={28} unoptimized />
          BuzzScout
        </Link>
        <Suspense fallback={<SiteNavigation />}>
          <CurrentSiteNavigation />
        </Suspense>
      </div>
    </header>
  );
}
