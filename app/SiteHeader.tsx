"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useId, useState, type ReactNode } from "react";
import { cn } from "cn";
import { SavedJobsImport } from "@/components/applications/SavedJobsImport";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import {
  currentNavigationHref,
  navigationLinks,
  usesReducedHeader,
  type Visitor,
} from "@/lib/domain/site-navigation";
import AccountMenu from "./AccountMenu";

const SIGN_IN_HREF = "/sign-in";
const GET_STARTED_HREF = "/onboarding";

const navLinkClass =
  "inline-flex min-h-11 items-center rounded-lg px-3.5 text-[0.9375rem] font-medium no-underline hover:bg-primary-wash aria-[current=page]:bg-primary-soft aria-[current=page]:font-bold aria-[current=page]:shadow-[inset_0_-2px_0_var(--primary-border)]";

function BeeIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M17 9c-2-4-5-5-6-4M31 9c2-4 5-5 6-4"
        className="stroke-foreground"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M24 44c-9-5-13-12-13-20a13 13 0 0 1 26 0c0 8-4 15-13 20Z"
        className="fill-primary stroke-foreground"
        strokeWidth="2.4"
      />
      <path
        d="M12.5 21h23M11.8 28h24.4"
        className="stroke-foreground"
        strokeWidth="4.4"
      />
      <path d="M15 34.5h18" className="stroke-foreground" strokeWidth="3.6" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
      className="size-5"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-[1.375rem] font-extrabold tracking-[-0.03em] no-underline"
    >
      <BeeIcon />
      BuzzScout
    </Link>
  );
}

function HeaderFrame({ children }: { children: ReactNode }) {
  return (
    <header className="relative z-3">
      <div className="border-divider relative mx-auto flex w-full max-w-[76rem] flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b px-4 py-2.5 sm:px-8">
        {children}
      </div>
    </header>
  );
}

function ReducedHeader() {
  return (
    <HeaderFrame>
      <Brand />
      <Button asChild variant="ghost" size="sm">
        <Link href="/">Exit setup</Link>
      </Button>
    </HeaderFrame>
  );
}

function visitorFrom({
  data,
  isPending,
}: ReturnType<typeof authClient.useSession>): Visitor {
  if (isPending) return "loading";
  return data ? "member" : "guest";
}

function MainNavigation({
  id,
  pathname,
  visitor,
  isExpanded,
}: {
  id: string;
  pathname: string;
  visitor: Visitor;
  isExpanded: boolean;
}) {
  const links = navigationLinks(visitor);
  const currentHref = currentNavigationHref(pathname, links);

  return (
    <nav
      id={id}
      aria-label="Main"
      className={cn(
        "order-3 w-full flex-col items-stretch gap-1 sm:order-none sm:flex sm:w-auto sm:flex-row sm:flex-wrap sm:items-center",
        isExpanded ? "flex" : "hidden",
      )}
    >
      {links.map(({ label, href }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === currentHref ? "page" : undefined}
          className={navLinkClass}
        >
          {label}
        </Link>
      ))}
      {visitor === "guest" && (
        <>
          <Link href={SIGN_IN_HREF} className={cn(navLinkClass, "sm:hidden")}>
            Sign in
          </Link>
          <Link
            href={GET_STARTED_HREF}
            className={cn(navLinkClass, "sm:hidden")}
          >
            Get started
          </Link>
        </>
      )}
    </nav>
  );
}

function GuestActions() {
  return (
    <>
      <Button asChild variant="ghost" className="hidden sm:inline-flex">
        <Link href={SIGN_IN_HREF}>Sign in</Link>
      </Button>
      <Button asChild size="sm" className="hidden sm:inline-flex">
        <Link href={GET_STARTED_HREF}>Get started</Link>
      </Button>
    </>
  );
}

function FullHeader({ pathname }: { pathname: string }) {
  const navId = useId();
  const session = authClient.useSession();
  const visitor = visitorFrom(session);
  const email = session.data?.user.email ?? "";
  const [expandedAt, setExpandedAt] = useState<string | null>(null);
  const isExpanded = expandedAt === pathname;

  return (
    <HeaderFrame>
      <Brand />
      <MainNavigation
        id={navId}
        pathname={pathname}
        visitor={visitor}
        isExpanded={isExpanded}
      />
      <div className="flex items-center gap-2">
        {visitor === "member" && <AccountMenu email={email} />}
        {visitor === "guest" && <GuestActions />}
        <Button
          type="button"
          variant="ghost"
          className="sm:hidden"
          aria-expanded={isExpanded}
          aria-controls={navId}
          onClick={() => setExpandedAt(isExpanded ? null : pathname)}
        >
          <MenuIcon />
          <span>Menu</span>
        </Button>
      </div>
      {visitor === "member" && <SavedJobsImport autoOpen />}
    </HeaderFrame>
  );
}

function PendingHeader() {
  return (
    <HeaderFrame>
      <Brand />
    </HeaderFrame>
  );
}

function CurrentHeader() {
  const pathname = usePathname();
  if (usesReducedHeader(pathname)) return <ReducedHeader />;
  return <FullHeader pathname={pathname} />;
}

export default function SiteHeader() {
  return (
    <Suspense fallback={<PendingHeader />}>
      <CurrentHeader />
    </Suspense>
  );
}
