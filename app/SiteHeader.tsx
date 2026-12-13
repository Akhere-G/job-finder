"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const links = [
  { label: "Search", href: "/search" },
  { label: "Saved", href: "/saved" },
] as const;

function SiteNavigation({ pathname }: { pathname?: string }) {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1">
      {links.map(({ label, href }) => (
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
  );
}

function CurrentSiteNavigation() {
  return <SiteNavigation pathname={usePathname()} />;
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
